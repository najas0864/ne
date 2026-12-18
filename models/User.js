import { Schema, model } from "mongoose";
import { hash, compare } from "bcryptjs";

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: {type: String,required: true,unique: true,lowercase: true,trim: true,},
  password: { type: String, required: true, minlength: 8, select: false },
  bio: { type: String, trim: true, maxlength: 500, default: "" },
  role: { type: String, enum: ["user", "admin"], default: "user" },
  createdAt: { type: Date, default: Date.now },
});

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await hash(this.password, 12);
});

userSchema.methods.comparePassword = function (candidate) {
  return compare(candidate, this.password);
};

const User = model("User", userSchema);
export default User;
