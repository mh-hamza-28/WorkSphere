import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import test, { after, before } from "node:test";
import jwt from "jsonwebtoken";
import { ActivityLog } from "../../../backend/src/models/activitylog.model.js";
import { User } from "../../../backend/src/models/user.model.js";

process.env.LOG_LEVEL = "error";
const { default: app } = await import("../../../backend/src/app.js");

let server;
let baseUrl;
let authUrl;

before(async () => {
  server = app.listen(0);
  await once(server, "listening");
  authUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
  baseUrl = `${authUrl}/verify-email`;
});

after(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("legacy verification GET redirects without consuming the token", async () => {
  const previousFrontendUrl = process.env.FRONTEND_URL;
  const originalFindOne = User.findOne;
  let lookupCount = 0;
  process.env.FRONTEND_URL = "https://frontend.example.test/";
  User.findOne = async () => {
    lookupCount += 1;
    return null;
  };

  try {
    const response = await fetch(`${baseUrl}/legacy-token`, { redirect: "manual" });

    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get("location"),
      "https://frontend.example.test/verify-email/legacy-token",
    );
    assert.equal(lookupCount, 0);
  } finally {
    User.findOne = originalFindOne;
    if (previousFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousFrontendUrl;
  }
});

test("verification POST hashes the token, verifies the user, and clears token fields", async () => {
  const token = "valid-test-token";
  const user = {
    emailverificationToken: createHash("sha256").update(token).digest("hex"),
    emailverificationExpiry: new Date(Date.now() + 60_000),
    isEmailVerified: false,
    save: async () => {},
  };
  const originalFindOne = User.findOne;
  let lookup;
  User.findOne = async (query) => {
    lookup = query;
    return user;
  };

  try {
    const response = await fetch(`${baseUrl}/${token}`, { method: "POST" });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.message, "Email verified successfully");
    assert.equal(user.isEmailVerified, true);
    assert.equal(user.emailverificationToken, undefined);
    assert.equal(user.emailverificationExpiry, undefined);
    assert.equal(lookup.emailverificationToken, createHash("sha256").update(token).digest("hex"));
    assert.ok(lookup.emailverificationExpiry.$gt <= Date.now());
  } finally {
    User.findOne = originalFindOne;
  }
});

test("verification POST rejects an unknown or expired token", async () => {
  const originalFindOne = User.findOne;
  User.findOne = async () => null;

  try {
    const response = await fetch(`${baseUrl}/invalid-token`, { method: "POST" });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.message, "Invalid or expired verification token");
  } finally {
    User.findOne = originalFindOne;
  }
});

test("verification POST confirms a pending email change without changing the account before confirmation", async () => {
  const token = "pending-email-token";
  const user = {
    _id: "507f1f77bcf86cd799439016",
    email: "old@example.test",
    pendingEmail: "new@example.test",
    pendingEmailVerificationToken: createHash("sha256").update(token).digest("hex"),
    pendingEmailVerificationExpiry: new Date(Date.now() + 60_000),
    isEmailVerified: true,
    save: async () => {},
  };
  const originalFindOne = User.findOne;
  User.findOne = async (query) => {
    if (query.emailverificationToken) return null;
    if (query.pendingEmailVerificationToken) return user;
    if (query.email === user.pendingEmail) return null;
    throw new Error("Unexpected user lookup");
  };

  try {
    const response = await fetch(`${baseUrl}/${token}`, { method: "POST" });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.message, "Email address updated successfully");
    assert.equal(user.email, "new@example.test");
    assert.equal(user.pendingEmail, undefined);
    assert.equal(user.pendingEmailVerificationToken, undefined);
    assert.equal(user.isEmailVerified, true);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("profile update saves profile fields and records account activity", async () => {
  const user = {
    _id: "507f1f77bcf86cd799439017",
    email: "profile@example.test",
    username: "old_name",
    fullname: "Old Name",
    isEmailVerified: true,
    save: async () => {},
    select: async () => user,
  };
  const originalMethods = {
    findById: User.findById,
    findOne: User.findOne,
    createActivityLog: ActivityLog.create,
  };
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = "test-access-token-secret";
  User.findById = () => ({
    select: async () => user,
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
  });
  User.findOne = async () => null;
  let activityPayload;
  ActivityLog.create = async (payload) => {
    activityPayload = payload;
    return payload;
  };
  const token = jwt.sign({ _id: user._id }, process.env.ACCESS_TOKEN_SECRET);

  try {
    const response = await fetch(`${authUrl}/profile`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ fullname: "Updated Name", username: "new_name", profileEmoji: "📊" }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.message, "Profile updated successfully");
    assert.equal(user.fullname, "Updated Name");
    assert.equal(user.username, "new_name");
    assert.equal(user.profileEmoji, "📊");
    assert.equal(activityPayload.action, "profile.updated");
    assert.match(activityPayload.details, /profile picture/);
  } finally {
    User.findById = originalMethods.findById;
    User.findOne = originalMethods.findOne;
    ActivityLog.create = originalMethods.createActivityLog;
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET;
    else process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});

test("profile update rejects an invalid username before saving", async () => {
  const user = {
    _id: "507f1f77bcf86cd799439018",
    email: "profile@example.test",
    username: "valid_name",
    fullname: "Profile Owner",
    select: async () => user,
  };
  const originalFindById = User.findById;
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = "test-access-token-secret";
  User.findById = () => ({
    select: async () => user,
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
  });
  const token = jwt.sign({ _id: user._id }, process.env.ACCESS_TOKEN_SECRET);

  try {
    const response = await fetch(`${authUrl}/profile`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ username: "invalid username" }),
    });

    assert.equal(response.status, 422);
    assert.equal(user.username, "valid_name");
  } finally {
    User.findById = originalFindById;
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET;
    else process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});

test("valid credentials create a short-lived cross-device verification session", async () => {
  const user = {
    isEmailVerified: false,
    isPasswordCorrect: async (password) => password === "correct-password",
    save: async () => {},
  };
  const originalFindOne = User.findOne;
  User.findOne = async () => user;

  try {
    const response = await fetch(`${authUrl}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "pending@example.test", password: "correct-password" }),
    });
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.match(body.verificationSession, /^[a-f0-9]{64}$/);
    assert.equal(
      user.loginVerificationToken,
      createHash("sha256").update(body.verificationSession).digest("hex"),
    );
    assert.ok(user.loginVerificationExpiry > new Date());
  } finally {
    User.findOne = originalFindOne;
  }
});

test("cross-device sign-in remains pending until email verification completes", async () => {
  const token = "b".repeat(64);
  const user = {
    isEmailVerified: false,
    loginVerificationExpiry: new Date(Date.now() + 60_000),
  };
  const originalFindOne = User.findOne;
  let query;
  User.findOne = async (input) => {
    query = input;
    return user;
  };

  try {
    const response = await fetch(`${authUrl}/complete-verification-login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ verificationSession: token }),
    });
    const body = await response.json();

    assert.equal(response.status, 202);
    assert.deepEqual(body.data, { verified: false });
    assert.equal(
      query.loginVerificationToken,
      createHash("sha256").update(token).digest("hex"),
    );
  } finally {
    User.findOne = originalFindOne;
  }
});

test("verified cross-device sign-in consumes its session and returns login tokens", async () => {
  const token = "c".repeat(64);
  const userId = "507f1f77bcf86cd799439015";
  const loggedInUser = { _id: userId, email: "verified@example.test" };
  const originalMethods = {
    findOne: User.findOne,
    findOneAndUpdate: User.findOneAndUpdate,
    findById: User.findById,
  };
  let findByIdCalls = 0;
  User.findOne = async () => ({ _id: userId, isEmailVerified: true });
  User.findOneAndUpdate = async () => ({ _id: userId });
  User.findById = () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) {
      return Promise.resolve({
        generateAccessToken: () => "access-token",
        generateRefreshToken: () => "refresh-token",
        save: async () => {},
      });
    }
    return {
      select: async () => loggedInUser,
    };
  };

  try {
    const response = await fetch(`${authUrl}/complete-verification-login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ verificationSession: token }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.data.user.email, "verified@example.test");
    assert.equal(body.data.accessToken, "access-token");
    assert.equal(response.headers.get("set-cookie").includes("refreshToken=refresh-token"), true);
  } finally {
    User.findOne = originalMethods.findOne;
    User.findOneAndUpdate = originalMethods.findOneAndUpdate;
    User.findById = originalMethods.findById;
  }
});

test("password reset revokes the existing refresh token", async () => {
  const user = {
    _id: "507f1f77bcf86cd799439019",
    forgotPasswordToken: "hashed-reset-token",
    forgotPasswordTokenExpiry: new Date(Date.now() + 60_000),
    refreshToken: "existing-refresh-token",
    save: async () => {},
  };
  const originalFindOne = User.findOne;
  const originalCreateActivityLog = ActivityLog.create;
  let activityPayload;
  User.findOne = async () => user;
  ActivityLog.create = async (payload) => {
    activityPayload = payload;
    return payload;
  };

  try {
    const response = await fetch(`${authUrl}/reset-password/reset-token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: "new-password" }),
    });

    assert.equal(response.status, 200);
    assert.equal(user.refreshToken, "");
    assert.equal(activityPayload.actor, user._id);
    assert.equal(activityPayload.action, "security.password_changed");
  } finally {
    User.findOne = originalFindOne;
    ActivityLog.create = originalCreateActivityLog;
  }
});
