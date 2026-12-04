import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

const registerSchema = z.object({
  name: z.string().min(2, "Nom complet requis"),
  email: z.string().email("Adresse e-mail invalide"),
  password: z.string().min(6, "Mot de passe de 6 caractères minimum"),
  affiliation: z.string().min(2, "Établissement / affiliation requis"),
  accountType: z.enum(["EXTERNAL", "A1"]).optional().default("EXTERNAL"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données invalides" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse e-mail." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    // Server-side restriction: public signup only allows EXTERNAL or A1
    const safeRole = parsed.data.accountType === "A1" ? "A1" : "EXTERNAL";

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: parsed.data.name.trim(),
        affiliation: parsed.data.affiliation.trim(),
        globalRole: safeRole,
      },
    });

    // Link any pending committee invitations for this email
    await prisma.committeeMember.updateMany({
      where: { email, userId: null },
      data: { userId: user.id, inviteAcceptedAt: new Date() },
    });

    await setSessionCookie(user);
    await recordAudit({
      actorId: user.id,
      action: "USER_REGISTERED",
      entityType: "User",
      entityId: user.id,
      metadata: { globalRole: user.globalRole },
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          affiliation: user.affiliation,
          globalRole: user.globalRole,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/auth/register]", err);
    return NextResponse.json({ error: "Erreur lors de la création du compte." }, { status: 500 });
  }
}
