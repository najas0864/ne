import { Router } from "express";
import User from "../models/User.js";
import Recipe from "../models/Recipe.js";
import Review from "../models/Review.js";
import { requireAdmin, setFlash } from "../middleware/auth.js";
import { safeNext } from "../lib/visibility.js";
const router = Router();

router.use(requireAdmin);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

router.get("/", async (req, res, next) => {
  try {
    const tab = req.query.tab === "reviews" ? "reviews" : "recipes";
    const status = ["visible", "hidden"].includes(req.query.status) ? req.query.status : "all";
    const q = String(req.query.q || "").trim().slice(0, 100);

    const [users, recipeTotal, reviewTotal, hiddenRecipes, hiddenReviews] = await Promise.all([
      User.countDocuments(),
      Recipe.countDocuments(),
      Review.countDocuments(),
      Recipe.countDocuments({ hidden: true }),
      Review.countDocuments({ hidden: true }),
    ]);

    const filter = status === "hidden" ? { hidden: true } : status === "visible" ? { hidden: { $ne: true } } : {};
    let recipes = [];
    let reviews = [];
    if (tab === "recipes") {
      if (q) filter.title = { $regex: escapeRegex(q), $options: "i" };
      recipes = await Recipe.find(filter).populate("author", "name email").sort({ createdAt: -1 }).limit(100);
    } else {
      if (q) filter.body = { $regex: escapeRegex(q), $options: "i" };
      reviews = await Review.find(filter)
        .populate("author", "name email")
        .populate("recipe", "title")
        .sort({ createdAt: -1 })
        .limit(100);
    }

    res.render("admin/dashboard", {
      title: "Admin dashboard",
      stats: { users, recipeTotal, reviewTotal, hiddenRecipes, hiddenReviews },
      tab, status, q, recipes, reviews,
    });
  } catch (err) { next(err); }
});

const setHidden = (Model, label, hidden) => async (req, res, next) => {
  try {
    const doc = await Model.findByIdAndUpdate(
      req.params.id,
      { hidden, hiddenAt: hidden ? new Date() : null, hiddenBy: hidden ? req.user._id : null },
      { new: true },
    );
    if (!doc) return res.status(404).render("error", { title: "Not found", status: 404, message: `${label} not found.` });
    setFlash(req, "success", `${label} ${hidden ? "hidden from users" : "is visible again"}.`);
    res.redirect(safeNext(req.body.next, `/admin?tab=${label === "Review" ? "reviews" : "recipes"}`));
  } catch (err) { next(err); }
};

router.post("/recipes/:id/hide", setHidden(Recipe, "Recipe", true));
router.post("/recipes/:id/unhide", setHidden(Recipe, "Recipe", false));
router.post("/reviews/:id/hide", setHidden(Review, "Review", true));
router.post("/reviews/:id/unhide", setHidden(Review, "Review", false));

export default router;
