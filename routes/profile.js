import { Router } from "express";
import User from "../models/User.js";
import Recipe from "../models/Recipe.js";
import Review from "../models/Review.js";
import { requireAuth, setFlash } from "../middleware/auth.js";
import { isAdmin } from "../lib/visibility.js";
const router = Router();

router.get("/:id", async (req, res, next) => {
  try {
    const profile = await User.findById(req.params.id);
    if (!profile) return res.status(404).render("error", { title: "Not found", status: 404, message: "User not found." });
    const isOwner = !!req.user && req.user._id === profile._id.toString();
    const seesHidden = isOwner || isAdmin(req.user);
    const visibility = seesHidden ? {} : { hidden: { $ne: true } };
    const recipes = await Recipe.find({ author: profile._id, ...visibility }).sort({createdAt: -1,});
    const reviewCount = await Review.countDocuments({ author: profile._id, ...visibility });
    res.render("profile/show", { title: `${profile.name}'s profile`, profile, recipes, reviewCount, isOwner });
  } catch (err) { next(err); }
});

router.get("/:id/edit", requireAuth, async (req, res, next) => {
  try {
    if (req.user._id !== req.params.id) return res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only edit your own profile." });
    const profile = await User.findById(req.params.id);
    res.render("profile/edit", { title: "Edit profile", profile, errors: [] });
  } catch (err) { next(err); }
});

router.post("/:id/edit", requireAuth, async (req, res, next) => {
  try {
    if (req.user._id !== req.params.id) return res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only edit your own profile." });
    const name = String(req.body.name || "").trim();
    const bio = String(req.body.bio || "").trim();
    if (name.length < 2 || name.length > 60 || bio.length > 500) {
      return res.status(400).render("profile/edit", { title: "Edit profile", profile: { ...req.body, _id: req.params.id }, errors: [{ msg: "Name must be 2–60 characters and bio no more than 500." }] });
    }
    const profile = await User.findByIdAndUpdate(req.params.id, { name, bio }, { new: true, runValidators: true });
    req.session.user.name = profile.name;
    setFlash(req, "success", "Profile updated.");
    res.redirect(`/profile/${profile._id}`);
  } catch (err) { next(err); }
});
export default router;
