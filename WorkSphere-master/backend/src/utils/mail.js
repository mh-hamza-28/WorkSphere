
import Mailgen from "mailgen";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const mailGenerator = new Mailgen({
  theme: "default",
  product: {
    name: "WorkSphere",
    link: "https://statuesque-lily-314b3a.netlify.app",
  },
});

const sendEmail = async (options) => {
  const emailTextual = mailGenerator.generatePlaintext(
    options.mailgenContent
  );

  const emailHtml = mailGenerator.generate(options.mailgenContent);

  const { data, error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL || "WorkSphere <onboarding@resend.dev>",
    to: options.email,
    subject: options.subject,
    text: emailTextual,
    html: emailHtml,
  });

  if (error) {
    console.error("Resend email service failed:", error);
    throw new Error("Email could not be sent.");
  }

  return data;
};

const emailVerificationMailgenContent = (username, verificationUrl) => {
  return {
    body: {
      title: "Email Verification",
      name: username,
      intro: "Welcome to WorkSphere! We're excited to have you on board.",
      action: {
        instructions: "To verify your email, please click the following button.",
        button: {
          color: "#22BC66",
          text: "Verify your email",
          link: verificationUrl,
        },
      },
      outro: "Need help? Just reply to this email.",
    },
  };
};

const forgotPasswordMailgenContent = (username, passwordResetUrl) => {
  return {
    body: {
      name: username,
      intro: "We received a request to reset your password.",
      action: {
        instructions: "To reset your password, click the following button.",
        button: {
          color: "#22BC66",
          text: "Reset password",
          link: passwordResetUrl,
        },
      },
      outro: "Need help? Just reply to this email.",
    },
  };
};

export {
  emailVerificationMailgenContent,
  forgotPasswordMailgenContent,
  sendEmail,
};
