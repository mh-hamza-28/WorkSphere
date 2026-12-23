
import Mailgen from "mailgen";
import { google } from "googleapis";

const oauth2Client = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  process.env.GMAIL_REDIRECT_URI
);

oauth2Client.setCredentials({
  refresh_token: process.env.GMAIL_REFRESH_TOKEN,
});

const gmail = google.gmail({
  version: "v1",
  auth: oauth2Client,
});

const mailGenerator = new Mailgen({
  theme: "default",
  product: {
    name: "WorkSphere",
    link: process.env.FRONTEND_URL || "https://workspheremanagement.netlify.app",
  },
});

const encodeBase64 = (content) =>
  Buffer.from(content, "utf-8")
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n");

const sendEmail = async (options) => {
  const emailTextual = mailGenerator.generatePlaintext(
    options.mailgenContent
  );

  const emailHtml = mailGenerator.generate(
    options.mailgenContent
  );

  const boundary = "WorkSphereEmailBoundary";

  const rawEmail = [
    `From: WorkSphere <${process.env.GMAIL_USER}>`,
    `To: ${options.email}`,
    `Subject: ${options.subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    encodeBase64(emailTextual),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    encodeBase64(emailHtml),
    `--${boundary}--`,
  ].join("\r\n");

  const encodedEmail = Buffer.from(rawEmail)
    .toString("base64url");

  try {
    const response = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw: encodedEmail,
      },
    });

    console.log("Gmail email sent successfully:", response.data.id);

    return response.data;
  } catch (error) {
    console.error("Gmail email service failed:", error.message);
    throw new Error("Email could not be sent.");
  }
};

const emailVerificationMailgenContent = (
  username,
  verificationUrl
) => {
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

const emailChangeVerificationMailgenContent = (
  username,
  verificationUrl
) => {
  return {
    body: {
      title: "Confirm your new email address",
      name: username,
      intro: "We received a request to change the email address on your WorkSphere account.",
      action: {
        instructions: "Confirm this email address by clicking the button below.",
        button: {
          color: "#22BC66",
          text: "Confirm email address",
          link: verificationUrl,
        },
      },
      outro: "If you did not request this change, you can ignore this email.",
    },
  };
};

const forgotPasswordMailgenContent = (
  username,
  passwordResetUrl
) => {
  return {
    body: {
      name: username,
      intro: "We received a request to reset the password of your account.",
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
  emailChangeVerificationMailgenContent,
  emailVerificationMailgenContent,
  forgotPasswordMailgenContent,
  sendEmail,
};
