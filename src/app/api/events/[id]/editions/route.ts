import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canExportEditions, canViewEventPayments, forbiddenResponse, requireAuth } from "@/lib/rbac";
import {
  generateAbstractBookPdf,
  generateAttendanceSheetPdf,
  generateParticipantsListPdf,
  generateProgrammePdf,
} from "@/lib/pdf-editions";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const type = req.nextUrl.searchParams.get("type") || "programme";
  const format = req.nextUrl.searchParams.get("format") || "pdf";
  const sessionId = req.nextUrl.searchParams.get("sessionId");

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizingCommittee: { select: { userId: true, role: true } },
      sessions: {
        orderBy: { startTime: "asc" },
        include: {
          presentations: {
            orderBy: { sortOrder: "asc" },
            include: {
              invitedSpeaker: true,
              submission: {
                select: {
                  id: true,
                  number: true,
                  title: true,
                  abstract: true,
                  keywords: true,
                  status: true,
                  authorsJson: true,
                },
              },
            },
          },
        },
      },
      registrations: {
        orderBy: [{ category: "asc" }, { fullName: "asc" }],
      },
    },
  });

  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canExportEditions(auth.user, event)) return forbiddenResponse();

  const eventDates = `${new Date(event.startDate).toLocaleDateString("fr-FR")} - ${new Date(
    event.endDate
  ).toLocaleDateString("fr-FR")}`;
  const canSeePayments = canViewEventPayments(auth.user, event, event.organizingCommittee);

  if (type === "programme") {
    const pdfBuf = await generateProgrammePdf({
      eventTitle: event.title,
      eventDates,
      venue: event.venue,
      sessions: event.sessions.map((s) => ({
        title: s.title,
        type: s.type,
        startTime: s.startTime,
        endTime: s.endTime,
        roomCode: s.roomCode,
        visioUrl: s.visioUrl,
        chairName: s.chairName,
        items: s.presentations
          .filter(
            (p) =>
              p.invitedSpeaker ||
              (p.submission && ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(p.submission.status))
          )
          .map((p) => {
            if (p.invitedSpeaker) {
              return {
                label: `[Invite] ${p.invitedSpeaker.topic || p.invitedSpeaker.name}`,
                speaker: `${p.invitedSpeaker.name} (${p.invitedSpeaker.affiliation})`,
                mode: p.speakerMode === "REMOTE" ? "A distance" : "Sur place",
              };
            }
            const authors = Array.isArray(p.submission?.authorsJson)
              ? (p.submission!.authorsJson as Array<{ name: string; affiliation: string }>)
                  .map((a) => `${a.name} (${a.affiliation})`)
                  .join(", ")
              : "";
            return {
              label: `[${p.submission!.number}] ${p.submission!.title}`,
              speaker: authors,
              mode: p.speakerMode === "REMOTE" ? "A distance" : "Sur place",
            };
          }),
      })),
    });

    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="programme-${event.slug}.pdf"`,
      },
    });
  }

  if (type === "abstract_book") {
    const pdfBuf = await generateAbstractBookPdf({
      eventTitle: event.title,
      eventDates,
      venue: event.venue,
      sessions: event.sessions.map((s) => ({
        title: s.title,
        papers: s.presentations
          .filter(
            (p) =>
              p.submission &&
              ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(p.submission.status)
          )
          .map((p) => {
            const sub = p.submission!;
            const authors = Array.isArray(sub.authorsJson)
              ? (sub.authorsJson as Array<{ name: string; affiliation: string }>)
                  .map((a) => `${a.name} (${a.affiliation})`)
                  .join(", ")
              : "";
            return {
              number: sub.number,
              title: sub.title,
              authors,
              abstract: sub.abstract,
              keywords: sub.keywords,
            };
          }),
      })),
    });

    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="livre-resumes-${event.slug}.pdf"`,
      },
    });
  }

  if (type === "participants_pdf") {
    const pdfBuf = await generateParticipantsListPdf({
      eventTitle: event.title,
      includePayments: canSeePayments,
      registrations: event.registrations.map((r) => ({
        fullName: r.fullName,
        affiliation: r.affiliation,
        category: r.category,
        attendanceMode: r.attendanceMode,
        paymentStatus: r.paymentStatus,
        checkedInAt: r.checkedInAt,
      })),
    });

    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="participants-${event.slug}.pdf"`,
      },
    });
  }

  if (type === "attendance_sheet") {
    const sess = sessionId
      ? event.sessions.find((s) => s.id === sessionId)
      : event.sessions[0];
    if (!sess) {
      return NextResponse.json({ error: "Aucune session trouvée pour la feuille d'émargement." }, { status: 404 });
    }

    const paidMap = new Map(event.registrations.map((r) => [r.email.toLowerCase(), r]));
    const attendees: Array<{ name: string; affiliation: string; role: string; present: boolean }> = [];

    for (const p of sess.presentations) {
      if (p.invitedSpeaker) {
        const reg = paidMap.get(p.invitedSpeaker.email.toLowerCase());
        attendees.push({
          name: p.invitedSpeaker.name,
          affiliation: p.invitedSpeaker.affiliation,
          role: "Conférencier invité",
          present: Boolean(reg?.checkedInAt),
        });
      } else if (p.submission && p.submission.status !== "WITHDRAWN_UNPAID") {
        const authors = Array.isArray(p.submission.authorsJson)
          ? (p.submission.authorsJson as Array<{ name: string; email?: string; affiliation: string }>)
          : [];
        const mainAuthor = authors[0];
        if (mainAuthor) {
          const reg = mainAuthor.email ? paidMap.get(mainAuthor.email.toLowerCase()) : undefined;
          attendees.push({
            name: mainAuthor.name,
            affiliation: mainAuthor.affiliation,
            role: `Auteur (${p.submission.number})`,
            present: Boolean(reg?.checkedInAt),
          });
        }
      }
    }

    for (const r of event.registrations) {
      if (!attendees.some((a) => a.name === r.fullName)) {
        attendees.push({
          name: r.fullName,
          affiliation: r.affiliation,
          role: r.category,
          present: Boolean(r.checkedInAt),
        });
      }
    }

    if (format === "csv") {
      const header = "Nom;Affiliation;Qualite;Present";
      const rows = attendees.map(
        (a) => `"${a.name}";"${a.affiliation}";"${a.role}";"${a.present ? "Oui" : "Non"}"`
      );
      return new NextResponse([header, ...rows].join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="emargement-${sess.id}.csv"`,
        },
      });
    }

    const pdfBuf = await generateAttendanceSheetPdf({
      eventTitle: event.title,
      sessionTitle: sess.title,
      sessionTime: `${new Date(sess.startTime).toLocaleDateString("fr-FR")} ${new Date(sess.startTime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`,
      roomCode: sess.roomCode,
      attendees,
    });

    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="emargement-${sess.id}.pdf"`,
      },
    });
  }

  return NextResponse.json({ error: "Type d'édition non supporté." }, { status: 400 });
}
