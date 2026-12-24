import { User } from "../models/user.model.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  emailChangeVerificationMailgenContent,
  emailVerificationMailgenContent,
  forgotPasswordMailgenContent,
  sendEmail,
} from "../utils/mail.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { logUserActivity } from "../services/activitylog.service.js";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
};

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");

const getEmailVerificationUrl = (token, verificationSession) =>
  `${getFrontendUrl()}/verify-email/${encodeURIComponent(token)}${
    verificationSession
      ? `?verificationSession=${encodeURIComponent(verificationSession)}`
      : ""
  }`;

const generateAccessAndRefreshTokens = async (userId) => {
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });
    return { accessToken, refreshToken };
  } catch (error) {
    throw new ApiError(
      500,
      "Something went wrong while generating access token",
    );
  }
};

const registerUser = asyncHandler(async (req, res) => {
  const { email, username, password, fullname } = req.body;
  
  const existedUser = await User.findOne({
    $or: [{ username }, { email }],
  });

  if (existedUser) {
    throw new ApiError(409, "User with email or username already exists", []);
  }

  const user = await User.create({
    email,  
    username,
    password,
    fullname,
    isEmailVerified: false,
  });

  const verificationSession = crypto.randomBytes(32).toString("hex");
  user.loginVerificationToken = crypto
    .createHash("sha256")
    .update(verificationSession)
    .digest("hex");
  user.loginVerificationExpiry = new Date(Date.now() + 25 * 60 * 1000);

  const { unHashedtoken, hashedToken, tokenExpiry } =
    user.generateTemporaryToken();

  user.emailverificationToken = hashedToken;
  user.emailverificationExpiry = tokenExpiry;

  await user.save({ validateBeforeSave: false });

  try {
    await sendEmail({
      email: user?.email,
      subject: "Please verify your email",
      mailgenContent: emailVerificationMailgenContent(
        user.username,
        getEmailVerificationUrl(unHashedtoken, verificationSession),
      ),
    });
  } catch (error) {
    await User.findByIdAndDelete(user._id);
    throw new ApiError(500, "Verification email could not be sent. Please check the Gmail API configuration.");
  }

  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken -emailverificationToken -emailverificationExpiry -pendingEmailVerificationToken -pendingEmailVerificationExpiry -loginVerificationToken -loginVerificationExpiry",
  );

  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering a user");
  }

  return res
    .status(201)
    .json(
      new ApiResponse(
        200,
        { user: createdUser, verificationSession },
        "User registered successfully and verification email has been sent on your email",
      ),
    );
});

const Login = asyncHandler (async(req,res)=>
{
const {email,password} = req.body;

if (!email)
{
    throw new ApiError(400,"Email is required");
}
const user = await User.findOne({email});

if (!user)
{
    throw new ApiError(400,"User not found");
}

const isPasswordValid = await user.isPasswordCorrect(password);

if (!isPasswordValid)
{
    throw new ApiError(400,"Invalid password");
}

if (!user.isEmailVerified)
{
    const verificationSession = crypto.randomBytes(32).toString("hex");
    user.loginVerificationToken = crypto
      .createHash("sha256")
      .update(verificationSession)
      .digest("hex");
    user.loginVerificationExpiry = new Date(Date.now() + 25 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    return res.status(403).json({
      success: false,
      statusCode: 403,
      message: "Please verify your email. This device will sign in automatically.",
      verificationSession,
      errors: [],
    });
}

const {accessToken, refreshToken} = await generateAccessAndRefreshTokens(user._id);

const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken -emailverificationToken -emailverificationExpiry -pendingEmailVerificationToken -pendingEmailVerificationExpiry -loginVerificationToken -loginVerificationExpiry",
  );

return res
.status(200)
.cookie("refreshToken", refreshToken, cookieOptions)
.cookie("accessToken", accessToken, cookieOptions)
.json(new ApiResponse
(200, 
   
    {
    success: true,
    user: loggedInUser,
    accessToken, refreshToken 
    }, 
    
    "User logged in successfully"
)
)
});

const completeVerificationLogin = asyncHandler(async (req, res) => {
  const { verificationSession } = req.body;
  const hashedSession = crypto
    .createHash("sha256")
    .update(verificationSession)
    .digest("hex");
  const pendingUser = await User.findOne({
    loginVerificationToken: hashedSession,
    loginVerificationExpiry: { $gt: new Date() },
  });

  if (!pendingUser) {
    throw new ApiError(401, "This sign-in session has expired. Please sign in again.");
  }

  if (!pendingUser.isEmailVerified) {
    return res
      .status(202)
      .json(new ApiResponse(202, { verified: false }, "Waiting for email verification"));
  }

  const user = await User.findOneAndUpdate(
    {
      _id: pendingUser._id,
      loginVerificationToken: hashedSession,
      loginVerificationExpiry: { $gt: new Date() },
      isEmailVerified: true,
    },
    {
      $unset: {
        loginVerificationToken: 1,
        loginVerificationExpiry: 1,
      },
    },
    { new: true },
  );

  if (!user) {
    throw new ApiError(401, "This sign-in session has already been used or expired.");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(user._id);
  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken -emailverificationToken -emailverificationExpiry -pendingEmailVerificationToken -pendingEmailVerificationExpiry -loginVerificationToken -loginVerificationExpiry",
  );

  return res
    .status(200)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .cookie("accessToken", accessToken, cookieOptions)
    .json(
      new ApiResponse(
        200,
        { user: loggedInUser, accessToken, refreshToken },
        "User logged in successfully",
      ),
    );
});

const LogoutUser = asyncHandler(async(req,res)=>{
await User.findByIdAndUpdate(req.user._id, 
{
    $set: { refreshToken: "" },
    $unset: {
      loginVerificationToken: 1,
      loginVerificationExpiry: 1,
    },
}, 
 
{
  returnDocument: 'after'
},
);  
return res
.status(200)
.clearCookie("refreshToken", cookieOptions)
.clearCookie("accessToken", cookieOptions)
.json(
  new ApiResponse(200, {},"User logged out successfully")); 
});

const getCurrentUser = asyncHandler(async(req,res)=>{
  return res
  .status(200)
  .json(new ApiResponse(200, req.user, "Current user retrieved successfully"));
});

const redirectToEmailVerification = asyncHandler(async (req, res) => {
  const { verificationToken } = req.params;

  if (!verificationToken) {
    throw new ApiError(400, "Verification token is missing");
  }

  return res.redirect(302, getEmailVerificationUrl(verificationToken));
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { verificationToken } = req.params;

  if (!verificationToken) {
    throw new ApiError(400, "Verification token is missing");
  }

  const hashedToken = crypto
    .createHash("sha256")
    .update(verificationToken)
    .digest("hex");

  let user = await User.findOne({
    emailverificationToken: hashedToken,
    emailverificationExpiry: { $gt: Date.now() },
  });

  const isPendingEmailChange = !user;
  if (!user) {
    user = await User.findOne({
      pendingEmailVerificationToken: hashedToken,
      pendingEmailVerificationExpiry: { $gt: Date.now() },
    });
  }

  if (!user) {
    throw new ApiError(400, "Invalid or expired verification token");
  }

  if (isPendingEmailChange) {
    const existingEmail = await User.findOne({
      email: user.pendingEmail,
      _id: { $ne: user._id },
    });
    if (existingEmail) {
      throw new ApiError(409, "That email address is already in use");
    }

    user.email = user.pendingEmail;
    user.pendingEmail = undefined;
    user.pendingEmailVerificationToken = undefined;
    user.pendingEmailVerificationExpiry = undefined;
  } else {
    user.emailverificationToken = undefined;
    user.emailverificationExpiry = undefined;
  }

  user.isEmailVerified = true;
  try {
    await user.save({ validateBeforeSave: false });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "That email address is already in use");
    }
    throw error;
  }
  return res
    .status(200)
    .json(new ApiResponse(200, {}, isPendingEmailChange ? "Email address updated successfully" : "Email verified successfully"));
});

const updateProfile = asyncHandler(async (req, res) => {
  const { fullname, username, email, profileEmoji } = req.body;
  if (fullname === undefined && username === undefined && email === undefined && profileEmoji === undefined) {
    throw new ApiError(400, "At least one profile field must be provided");
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const changedFields = [];
  if (fullname !== undefined && fullname !== user.fullname) {
    user.fullname = fullname;
    changedFields.push("full name");
  }
  if (profileEmoji !== undefined && profileEmoji !== user.profileEmoji) {
    user.profileEmoji = profileEmoji;
    changedFields.push("profile picture");
  }

  if (username !== undefined && username !== user.username) {
    const existingUsername = await User.findOne({
      username,
      _id: { $ne: user._id },
    });
    if (existingUsername) {
      throw new ApiError(409, "That username is already in use");
    }
    user.username = username;
    changedFields.push("username");
  }

  let emailChangeRequested = false;
  let emailChangeVerificationUrl;
  if (email !== undefined && email !== user.email) {
    const existingEmail = await User.findOne({
      $or: [{ email }, { pendingEmail: email }],
      _id: { $ne: user._id },
    });
    if (existingEmail) {
      throw new ApiError(409, "That email address is already in use");
    }

    const { unHashedtoken, hashedToken, tokenExpiry } =
      user.generateTemporaryToken();
    user.pendingEmail = email;
    user.pendingEmailVerificationToken = hashedToken;
    user.pendingEmailVerificationExpiry = tokenExpiry;
    emailChangeVerificationUrl = getEmailVerificationUrl(unHashedtoken);
    emailChangeRequested = true;
    changedFields.push("email");
  }

  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "That email address or username is already in use");
    }
    throw error;
  }

  if (emailChangeRequested) {
    await sendEmail({
      email: user.pendingEmail,
      subject: "Confirm your new WorkSphere email",
      mailgenContent: emailChangeVerificationMailgenContent(
        user.username,
        emailChangeVerificationUrl,
      ),
    });
  }

  if (changedFields.length > 0) {
    await logUserActivity({
      actor: user._id,
      action: "profile.updated",
      details: `Updated profile fields: ${changedFields.join(", ")}.`,
    });
  }

  const updatedUser = await User.findById(user._id).select(
    "-password -refreshToken -emailverificationToken -emailverificationExpiry -pendingEmailVerificationToken -pendingEmailVerificationExpiry -loginVerificationToken -loginVerificationExpiry",
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      { user: updatedUser, pendingEmail: emailChangeRequested ? user.pendingEmail : undefined },
      emailChangeRequested
        ? "A confirmation link has been sent to your new email address. Your current email remains active until you confirm it."
        : "Profile updated successfully",
    ),
  );
});

const resendEmailVerification = asyncHandler(async(req,res)=>{
  if (!req.user?._id && !req.body.email) {
    throw new ApiError(400, "Email is required");
  }

  const user = req.user?._id
    ? await User.findById(req.user._id)
    : await User.findOne({ email: req.body.email.toLowerCase() });

if(!user)
{
  throw new ApiError(404, "User not found");
}

if (user.isEmailVerified)
{
  throw new ApiError(409, "Email is already verified");
}
const { verificationSession } = req.body;
let activeVerificationSession;
if (verificationSession) {
  const hashedSession = crypto
    .createHash("sha256")
    .update(verificationSession)
    .digest("hex");
  if (
    user.loginVerificationToken === hashedSession &&
    user.loginVerificationExpiry > new Date()
  ) {
    activeVerificationSession = verificationSession;
  }
}
const { unHashedtoken, hashedToken, tokenExpiry } =
    user.generateTemporaryToken();

  user.emailverificationToken = hashedToken;
  user.emailverificationExpiry = tokenExpiry;

  await user.save({ validateBeforeSave: false });

  await sendEmail({
    email: user?.email,
    subject: "Please verify your email",
    mailgenContent: emailVerificationMailgenContent(
      user.username,
      getEmailVerificationUrl(unHashedtoken, activeVerificationSession),
    ),
  });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { email: user.email },
        "Verification email resent successfully",
      ),
    );
});

const refreshAccessToken = asyncHandler(async(req,res)=>{
  const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken;

  if (!incomingRefreshToken)
  {
    throw new ApiError(401, "Refresh token is missing");
  }

  try
  {
   const decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);

   const user = await User.findById(decodedToken?._id);
   if (!user)   {
    throw new ApiError(401, "Invalid refresh token");
    }
    if (incomingRefreshToken !== user?.refreshToken)
    {
      throw new ApiError(401, "Refresh token expired, please login again");
    }

const { accessToken, refreshToken:newRefreshToken } = await generateAccessAndRefreshTokens(user._id);

user.refreshToken = newRefreshToken;
await user.save();

return res
.status(200)
.cookie("refreshToken", newRefreshToken, cookieOptions)
.cookie("accessToken", accessToken, cookieOptions)
.json(
  new ApiResponse(200,
    {
      accessToken,
      refreshToken: newRefreshToken,
    },
    "Access token refreshed successfully"
  ));
  }

  catch (error)
  {
    throw new ApiError(401, "invalid refresh token");
  }
});

const forgotPasswordRequest = asyncHandler(async(req,res)=>{
  const {email} = req.body;
  const user = await User.findOne({ email });

  if (!user)
  {
    throw new ApiError(404, "User with this email does not exist");
  }

const { unHashedtoken, hashedToken, tokenExpiry } = user.generateTemporaryToken();

user.forgotPasswordToken = hashedToken;
user.forgotPasswordTokenExpiry = tokenExpiry;

await user.save({ validateBeforeSave: false });

await sendEmail({
  email: user?.email,
  subject: "Password Reset Request",
  mailgenContent: forgotPasswordMailgenContent(
    user.username,
    `${process.env.FORGOT_PASSWORD_URL || `${process.env.FRONTEND_URL || "http://localhost:5173"}/reset-password`}/${unHashedtoken}`,
  ),
});
return res
.status(200)
.json(
  new ApiResponse(200, {}, "Password reset instructions have been sent to your email")
);
});

const resetForgottenPassword = asyncHandler(async(req,res)=>{
  const {newPassword} = req.body;
  const {resetToken} = req.params;

  let hashedToken = crypto
.createHash("sha256")
.update(resetToken)
.digest("hex");

const user = await User.findOne({
  forgotPasswordToken: hashedToken,
  forgotPasswordTokenExpiry: { $gt: Date.now() }
  })

  if (!user)
{
  throw new ApiError(400, "Invalid or expired password reset token");
}
user.forgotPasswordTokenExpiry = undefined;
user.forgotPasswordToken = undefined;

user.password = newPassword;
user.refreshToken = "";
user.loginVerificationToken = undefined;
user.loginVerificationExpiry = undefined;
await user.save();
await logUserActivity({
  actor: user._id,
  action: "security.password_changed",
  details: "Changed the account password.",
});

return res
.status(200)
.json(
  new ApiResponse(200, {}, "Password has been reset successfully")
);
});

const changeCurrentPassword = asyncHandler(async(req,res)=>{
   const {oldPassword, newPassword} = req.body;
   const user = await User.findById(req.user?._id);

   const isPasswordValid =await user.isPasswordCorrect(oldPassword);

   if (!isPasswordValid)
    {
      throw new ApiError(400, "Old password is incorrect");
    }
    user.password = newPassword;
    user.refreshToken = "";
    user.loginVerificationToken = undefined;
    user.loginVerificationExpiry = undefined;
    await user.save();
    return res
    .status(200)
    .json(
      new ApiResponse(200, {}, "Password has been changed successfully")
    );
  });


export { registerUser, generateAccessAndRefreshTokens, Login, completeVerificationLogin, LogoutUser, getCurrentUser, updateProfile, verifyEmail, redirectToEmailVerification, resendEmailVerification, refreshAccessToken,forgotPasswordRequest, resetForgottenPassword, changeCurrentPassword };
