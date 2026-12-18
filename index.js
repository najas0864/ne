import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import path, { dirname, join } from "path";
import { fileURLToPath } from "url";
import morgan from "morgan";
import methodOverride from "method-override";

import authRoutes from "./routes/auth.js";
import recipeRoutes from "./routes/recipes.js";
import profileRoutes from "./routes/profile.js";
import adminRoutes from "./routes/admin.js";
import { attachUser } from "./middleware/auth.js";
import { conectDB } from "./config/db.js";
import Recipe from "./models/Recipe.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const port = process.env.PORT || 8000;
const app = express();
dotenv.config();
conectDB();

app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.set("view engine", "pug");
app.set("views", join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.use(morgan("dev"));
app.use(methodOverride("_method"));
app.use("/public", express.static(join(__dirname, "public")));
app.use("/uploads", express.static(join(__dirname, "uploads")));
app.use(
  session({
    name: "recipe.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGO_URL }),
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);
app.use(attachUser);

app.get("/", async (req, res, next) => {
  try {
    const recipes = await Recipe.find({ hidden: { $ne: true } }).populate("author", "name").sort({ createdAt: -1 }).limit(9);
    res.render("home", { title: "Discover recipes", recipes });
  } catch (err) {
    next(err);
  }
});

app.use("/auth", authRoutes);
app.use("/recipes", recipeRoutes);
app.use("/profile", profileRoutes);
app.use("/admin", adminRoutes);

app.get("/dashboard", (req, res) => {
  if (!req.user) return res.redirect("/auth/login");
  res.redirect(`/profile/${req.user._id}`);
});

app.use((req, res) =>
  res.status(404).render("error", {
    title: "Page not found",
    status: 404,
    message: "We couldn't find that page.",
  }),
);
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render("error", {
    title: "Something went wrong",
    status: err.status || 500,
    message:
      process.env.NODE_ENV === "production"
        ? "Please try again later."
        : err.message,
  });
});
app.listen(port, () => console.log(`http://localhost:${port}`));
