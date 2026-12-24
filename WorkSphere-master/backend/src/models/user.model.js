import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const profileEmojis = ["🧭", "📊", "🗂️", "🧩", "🌿", "💡", "⚙️", "📚"];

const userSchema = new Schema(
    {
        avatar: 
         {
            type: {
                url: String,
                localPath: String,
        },
        default:
        {
            url: "",
            localPath: ""

        }
         },

         username: 
         {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim:true,
            index: true
         },

         email: 
         {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim:true
         },

        fullname: 
         {
            type: String,
            required: true,
            
         },

        profileEmoji: {
            type: String,
            enum: profileEmojis,
            default: null,
        },

        password: 
         {
            type: String,
            required: [true, "password is required"]
         },

        isEmailVerified: 
         {
            type: Boolean,
            default: false
         },

         refreshToken:
         {
            type: String,
    
         },

         forgotPasswordToken:
         {
            type: String,
         },

         forgotPasswordTokenExpiry:
         {
            type: Date,
         },

        emailverificationToken:
         {
                type: String,
         },

        emailverificationExpiry:
         {
                type: Date,
         },

        pendingEmail: {
            type: String,
            lowercase: true,
            trim: true,
        },

        pendingEmailVerificationToken: {
            type: String,
        },

        pendingEmailVerificationExpiry: {
            type: Date,
        },

        loginVerificationToken: {
            type: String,
        },
        loginVerificationExpiry: {
            type: Date,
        }

    },

    {
        timestamps: true,
    },

);

userSchema.pre("save", async function () {
    if(!this.isModified("password")) return;
    this.password = await bcrypt.hash(this.password, 10);
});

userSchema.virtual("fullName").get(function () {
    return this.fullname;
});

userSchema.set("toJSON", { virtuals: true });
userSchema.set("toObject", { virtuals: true });

userSchema.methods.isPasswordCorrect = async function (password){
    return await bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = function (){
    return jwt.sign(
        {
            _id: this._id,
            email: this.email,
            username: this.username,
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY
        }
    );
};

userSchema.methods.generateRefreshToken = function (){
    return jwt.sign(
        {
            _id: this._id,        
        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: process.env.REFRESH_TOKEN_EXPIRY
        },
    );
};

userSchema.methods.generateTemporaryToken = function (){
    const unHashedtoken = crypto.randomBytes(32).toString("hex");

    const hashedToken = crypto
    .createHash("sha256")
    .update(unHashedtoken)
    .digest("hex");

    const tokenExpiry = Date.now() + 20 * 60 * 1000;
    return { unHashedtoken, hashedToken, tokenExpiry}; 
};



export const User = mongoose.model("User", userSchema);
