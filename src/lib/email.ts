import nodemailer from "nodemailer";
import { prisma } from "./prisma";

interface SendNotificationInput {
  userId?: string | null;
  email: string;
  title: string;
  message: string;
  link?: string;
  emailEnabled?: boolean;
}

export async function notifyUserAndEmail(input: SendNotificationInput) {
  let emailSentAt: Date | null = null;

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #00843d; border-radius: 10px;">
      <div style="font-size: 12px; font-weight: 700; color: #c8252c; letter-spacing: 0.05em; text-transform: uppercase;">PUI – R6 Manifestations scientifiques</div>
      <h2 style="color: #0f172a; margin-top: 8px;">${input.title}</h2>
      <p style="color: #334155; line-height: 1.6;">${input.message}</p>
      ${
        input.link
          ? `<p style="margin-top: 20px;"><a href="${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}${input.link}" style="display: inline-block; background: #00843d; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 600;">Accéder à la plateforme</a></p>`
          : ""
      }
      <hr style="margin-top: 24px; border: none; border-top: 1px solid #e2e8f0;" />
      <p style="font-size: 12px; color: #64748b;">Notification automatique — PUI R6 Université</p>
    </div>
  `;

  if (input.emailEnabled !== false) {
    try {
      await prisma.devEmail.create({
        data: {
          to: input.email,
          subject: `[PUI-R6] ${input.title}`,
          html,
          text: `${input.title}\n\n${input.message}${input.link ? `\n\nLien: ${input.link}` : ""}`,
        },
      });
    } catch (err) {
      console.warn("[email] Could not log dev email:", err);
    }

    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "127.0.0.1",
        port: Number(process.env.SMTP_PORT || 1025),
        secure: false,
        connectionTimeout: 1500,
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM || "no-reply@pui-r6.univ.dz",
        to: input.email,
        subject: `[PUI-R6] ${input.title}`,
        text: `${input.title}\n\n${input.message}${input.link ? `\n\nLien: ${input.link}` : ""}`,
        html,
      });
      emailSentAt = new Date();
    } catch {
      // MailHog not running in local dev without Docker — DevEmail table preserves the full email for inspection
    }
  }

  return prisma.notification.create({
    data: {
      userId: input.userId ?? null,
      email: input.email,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
      emailSentAt,
    },
  });
}
