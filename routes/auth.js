import { Router } from "express";
import crypto from "crypto";
import { body, validationResult } from "express-validator";
import User from "../models/User.js";
import { setFlash } from "../middleware/auth.js";
import { getOtp } from "../config/mail.js";
import { hash } from "bcryptjs";
const router = Router();

const generatePassword = (length = 12) => {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$!";
  return Array.from( { length }, () => chars[crypto.randomInt(chars.length)], ).join("");
};
router.get("/signup", (req, res) => res.render("auth/signup", { title: "Create account", errors: [] }));
router.post("/signup", [
  body("name").trim().isLength({ min: 2, max: 60 }).withMessage("Name must be 2–60 characters."),
  body("email").trim().isEmail().withMessage("Enter a valid email."),
  body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters.")
], async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).render("auth/signup", { title: "Create account", errors: errors.array(), form: req.body });
  try {
    const email = req.body.email.toLowerCase().trim();
    if (await User.findOne({ email })) return res.status(409).render("auth/signup", {
      title: "Create account", errors: [{ msg: "An account with this email already exists." }], form: req.body
    });
    const user = await User.create({ name: req.body.name, email, password: req.body.password });
    req.session.user = { _id: user._id.toString(), name: user.name, email: user.email };
    setFlash(req, "success", "Welcome! Your account is ready.");
    res.redirect(`/profile/${user._id}`);
  } catch (err) { next(err); }
});

router.get("/login", (req, res) => res.render("auth/login", { title: "Log in", errors: [] }));
router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(String(req.body.password || "")))) {
      return res.status(401).render("auth/login", {
        title: "Log in", errors: [{ msg: "Email or password is incorrect." }], form: { email }
      });
    }
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = { _id: user._id.toString(), name: user.name, email: user.email };
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.redirect(`/profile/${user._id}`);
      });
    });
  } catch (err) { next(err); }
});

router.post("/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("recipe.sid");
    res.redirect("/");
  });
});
router.get("/reset-password", (req, res) => res.render("auth/reset-password", { title: "Reset password", errors: [] }),);
router.post("/verify-email",[body("email").trim().isEmail().withMessage("Enter a valid email.")],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).render("auth/reset-password", {
      title: "Verify Email",
      errors: errors.array(),
      form: req.body,
    });
    try {
      const email = req.body.email.toLowerCase().trim();
      const newPassword = generatePassword(12);
      if (!(await User.findOne({ email }))) return res.status(404).render("auth/reset-password", {
        title: "Verify Email",
        errors: [{ msg: "Email not found." }],
        form: req.body,
      });
      if (await User.findOne({ email })) await getOtp(email, newPassword);
      const password = await hash(newPassword, 12);
      const response = await User.findOneAndUpdate({ email }, { password: password }, { new: true });
      if (response) return res.status(409).render("auth/login", {
        title: "Log in",
        errors: [{ msg: `Email verified Password sent to ${email}` }],
        form: req.body,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
