import { HttpError } from "../utils/http-error";
import { authConfig } from "./config";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const sendEmail = async (message: EmailMessage): Promise<void> => {
  if (!authConfig.resendApiKey) {
    if (authConfig.isProduction) {
      throw new HttpError(503, "Email delivery is not configured. Set RESEND_API_KEY.");
    }
    if (!authConfig.isTest) {
      console.log(
        `[mail:dev] To: ${message.to} | Subject: ${message.subject}\n${message.text}\n`,
      );
    }
    return;
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authConfig.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: authConfig.emailFrom,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error(`[mail] Provider returned status ${response.status}; email not delivered.`);
      throw new HttpError(502, "Email delivery failed. Please try again later.");
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error("[mail] Email delivery failed due to a network error.");
    throw new HttpError(502, "Email delivery failed. Please try again later.");
  }
};

const wrapHtml = (heading: string, bodyText: string, ctaUrl: string, ctaLabel: string): string =>
  `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#f6f7fb;padding:24px"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border:1px solid #e4e7f0"><h2 style="margin:0 0 12px;color:#1c2333">${heading}</h2><p style="color:#5d667a;line-height:1.5">${bodyText}</p><p><a href="${ctaUrl}" style="display:inline-block;background:#5b4cf5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${ctaLabel}</a></p><p style="font-size:12px;color:#5d667a;word-break:break-all">Or copy this link: ${ctaUrl}</p></div></body></html>`;

export const sendPasswordResetEmail = async (to: string, token: string): Promise<void> => {
  const resetUrl = `${authConfig.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to,
    subject: "Reset your FastNextJS password",
    text: `Use this link within 30 minutes to reset your password: ${resetUrl}\nIf you did not request this, ignore this email.`,
    html: wrapHtml(
      "Reset your password",
      "We received a request to reset your password. This link expires in 30 minutes. If you did not request this, you can safely ignore this email.",
      resetUrl,
      "Reset password",
    ),
  });
};

export const sendVerificationEmail = async (to: string, token: string): Promise<void> => {
  const verifyUrl = `${authConfig.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to,
    subject: "Verify your FastNextJS email address",
    text: `Verify your email address (valid for 24 hours): ${verifyUrl}`,
    html: wrapHtml(
      "Verify your email",
      "Confirm your email address to unlock all features on your account. This link expires in 24 hours.",
      verifyUrl,
      "Verify email",
    ),
  });
};
