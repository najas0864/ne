import { Router } from "express";
import multer, { diskStorage } from "multer";
import { mkdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, extname } from "path";
import { body, validationResult } from "express-validator";
import Recipe from "../models/Recipe.js";
import Review from "../models/Review.js";
import { requireAuth, setFlash } from "../middleware/auth.js";
import { canViewRecipe, canViewReview, reviewVisibilityFilter } from "../lib/visibility.js";
const router = Router();


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const uploadDir = join(__dirname, "..", "uploads");

mkdirSync(uploadDir, { recursive: true });
const storage = diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random()*1e9)}${extname(file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    cb(allowed.includes(file.mimetype) ? null : new Error("Upload a JPG, PNG, WEBP, or GIF image."), allowed.includes(file.mimetype));
  }
});

router.get("/", async (req, res, next) => {
  try {
    const { q = "", category = "", sort = "newest" } = req.query;
    const filter = { hidden: { $ne: true } };
    if (category) filter.category = category;
    if (q.trim()) filter.$text = { $search: q.trim() };
    let query = Recipe.find(filter).populate("author", "name");
    if (sort === "oldest") query = query.sort({ createdAt: 1 });
    else query = query.sort({ createdAt: -1 });
    const recipes = await query.limit(60);
    const reviews = await Review.aggregate([{ $match: { hidden: { $ne: true } } }, { $group: { _id: "$recipe", average: { $avg: "$rating" }, count: { $sum: 1 } } }]);
    const stats = Object.fromEntries(reviews.map(r => [r._id.toString(), { average: r.average.toFixed(1), count: r.count }]));
    res.render("recipes/index", { title: "Explore recipes", recipes, stats, filters: { q, category, sort } });
  } catch (err) { next(err); }
});

router.get("/new", requireAuth, (req, res) => res.render("recipes/form", { title: "Share a recipe", recipe: {}, errors: [] }));
router.post("/", requireAuth, upload.single("image"), [
  body("title").trim().isLength({ min: 3, max: 120 }).withMessage("Title must be 3–120 characters."),
  body("description").trim().isLength({ min: 10, max: 1500 }).withMessage("Description must be at least 10 characters."),
  body("instructions").trim().isLength({ min: 10, max: 10000 }).withMessage("Add clear cooking instructions.")
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).render("recipes/form", { title: "Share a recipe", recipe: req.body, errors: errors.array() });
    const ingredients = String(req.body.ingredients || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 80);
    const recipe = await Recipe.create({
      title: req.body.title, description: req.body.description, instructions: req.body.instructions,
      ingredients, category: req.body.category, prepMinutes: Number(req.body.prepMinutes || 0),
      cookMinutes: Number(req.body.cookMinutes || 0), image: req.file ? `/uploads/${req.file.filename}` : "",
      author: req.user._id
    });
    setFlash(req, "success", "Your recipe has been published.");
    res.redirect(`/recipes/${recipe._id}`);
  } catch (err) { next(err); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const recipe = await Recipe.findById(req.params.id).populate(
      "author",
      "name",
    );
    if (!recipe || !canViewRecipe(recipe, req.user)) return res.status(404).render("error", { title: "Not found", status: 404, message: "Recipe not found." });
    const reviews = await Review.find({ recipe: recipe._id, ...reviewVisibilityFilter(req.user) })
      .populate("author", "name")
      .populate("replies.author", "name")
      .sort({ createdAt: -1 });
    const myReview = req.user ? reviews.find(r => r.author._id.toString() === req.user._id) : null;
    const visibleCount = reviews.filter(r => !r.hidden).length;
    res.render("recipes/show", { title: recipe.title, recipe, reviews, myReview, visibleCount });
  } catch (err) { next(err); }
});

const reviewValidators = [
  body("rating").isInt({ min: 1, max: 5 }).withMessage("Choose a rating from 1 to 5."),
  body("body").trim().isLength({ min: 3, max: 2000 }).withMessage("Review must be 3–2000 characters.")
];

router.post("/:id/reviews", requireAuth, reviewValidators, async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) { setFlash(req, "error", errors.array()[0].msg); return res.redirect(`/recipes/${req.params.id}#reviews`); }
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe || !canViewRecipe(recipe, req.user)) return res.status(404).render("error", { title: "Not found", status: 404, message: "Recipe not found." });
    if (recipe.author.toString() === req.user._id) {
      setFlash(req, "error", "You can't review your own recipe.");
      return res.redirect(`/recipes/${recipe._id}#reviews`);
    }
    if (await Review.exists({ recipe: recipe._id, author: req.user._id })) {
      setFlash(req, "error", "You have already reviewed this recipe. Edit your review instead.");
      return res.redirect(`/recipes/${recipe._id}#reviews`);
    }
    await Review.create({ recipe: recipe._id, author: req.user._id, rating: Number(req.body.rating), body: req.body.body });
    setFlash(req, "success", "Your review has been posted.");
    res.redirect(`/recipes/${recipe._id}#reviews`);
  } catch (err) {
    if (err.code === 11000) return res.redirect(`/recipes/${req.params.id}#reviews`);
    next(err);
  }
});

const loadOwnReview = async (req, res) => {
  const [recipe, review] = await Promise.all([
    Recipe.findById(req.params.id),
    Review.findOne({ _id: req.params.reviewId, recipe: req.params.id }),
  ]);
  if (!recipe || !review || !canViewRecipe(recipe, req.user)) {
    res.status(404).render("error", { title: "Not found", status: 404, message: "Review not found." });
    return null;
  }
  if (review.author.toString() !== req.user._id) {
    res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only edit your own reviews." });
    return null;
  }
  return { recipe, review };
};

router.get("/:id/reviews/:reviewId/edit", requireAuth, async (req, res, next) => {
  try {
    const found = await loadOwnReview(req, res);
    if (!found) return;
    res.render("recipes/review-edit", { title: "Edit review", recipe: found.recipe, review: found.review, errors: [] });
  } catch (err) { next(err); }
});

router.put("/:id/reviews/:reviewId", requireAuth, reviewValidators, async (req, res, next) => {
  try {
    const found = await loadOwnReview(req, res);
    if (!found) return;
    const { recipe, review } = found;
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).render("recipes/review-edit", {
        title: "Edit review", recipe, review: { ...review.toObject(), rating: Number(req.body.rating), body: req.body.body }, errors: errors.array()
      });
    }
    review.rating = Number(req.body.rating);
    review.body = req.body.body;
    review.editedAt = new Date();
    await review.save();
    setFlash(req, "success", "Your review has been updated.");
    res.redirect(`/recipes/${recipe._id}#review-${review._id}`);
  } catch (err) { next(err); }
});

router.post("/:id/reviews/:reviewId/replies", requireAuth, [
  body("body").trim().isLength({ min: 2, max: 1000 }).withMessage("Reply must be 2–1000 characters.")
], async (req, res, next) => {
  try {
    const [recipe, review] = await Promise.all([
      Recipe.findById(req.params.id),
      Review.findOne({ _id: req.params.reviewId, recipe: req.params.id }),
    ]);
    if (!recipe || !review || !canViewRecipe(recipe, req.user) || !canViewReview(review, req.user)) {
      return res.status(404).render("error", { title: "Not found", status: 404, message: "Review not found." });
    }
    const bodyText = String(req.body.body || "").trim();
    if (bodyText.length < 2 || bodyText.length > 1000) {
      setFlash(req, "error", "Reply must be 2–1000 characters.");
      return res.redirect(`/recipes/${req.params.id}#reviews`);
    }
    review.replies.push({ author: req.user._id, body: bodyText });
    await review.save();
    setFlash(req, "success", "Reply added.");
    res.redirect(`/recipes/${req.params.id}#review-${review._id}`);
  } catch (err) { next(err); }
});

router.get("/:id/edit", requireAuth, async (req, res, next) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.status(404).render("error", { title: "Not found", status: 404, message: "Recipe not found." });
    if (recipe.author.toString() !== req.user._id) return res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only edit your own recipes." });
    res.render("recipes/form", { title: "Edit recipe", recipe, errors: [], editing: true });
  } catch (err) { next(err); }
});

router.put("/:id", requireAuth, upload.single("image"), async (req, res, next) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.status(404).render("error", { title: "Not found", status: 404, message: "Recipe not found." });
    if (recipe.author.toString() !== req.user._id) return res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only edit your own recipes." });
    recipe.title = String(req.body.title || "").trim();
    recipe.description = String(req.body.description || "").trim();
    recipe.instructions = String(req.body.instructions || "").trim();
    recipe.ingredients = String(req.body.ingredients || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 80);
    recipe.category = req.body.category;
    recipe.prepMinutes = Number(req.body.prepMinutes || 0);
    recipe.cookMinutes = Number(req.body.cookMinutes || 0);
    if (req.file) recipe.image = `/uploads/${req.file.filename}`;
    await recipe.save();
    setFlash(req, "success", "Recipe updated.");
    res.redirect(`/recipes/${recipe._id}`);
  } catch (err) { next(err); }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.redirect("/recipes");
    if (recipe.author.toString() !== req.user._id) return res.status(403).render("error", { title: "Forbidden", status: 403, message: "You can only delete your own recipes." });
    await Promise.all([Recipe.deleteOne({ _id: recipe._id }), Review.deleteMany({ recipe: recipe._id })]);
    setFlash(req, "success", "Recipe deleted.");
    res.redirect(`/profile/${req.user._id}`);
  } catch (err) { next(err); }
});

export default router;
