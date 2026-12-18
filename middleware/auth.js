import User from "../models/User.js";
const attachUser = async (req, res, next) => {
  try {
    let user = null;
    if (req.session.user) {
      const record = await User.findById(req.session.user._id).select("role").lean();
      if (record) user = { ...req.session.user, role: record.role || "user" };
    }
    req.user = user;
    res.locals.currentUser = user;
    res.locals.isAdmin = !!user && user.role === "admin";
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
  } catch (err) {
    next(err);
  }
}
const requireAuth = (req, res, next) => {
  if (!req.user) {
    req.session.flash = { type: "error", message: "Please log in to continue." };
    return res.redirect("/auth/login");
  }
  next();
}
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    req.session.flash = { type: "error", message: "Please log in to continue." };
    return res.redirect("/auth/login");
  }
  if (req.user.role !== "admin") {
    return res.status(403).render("error", { title: "Forbidden", status: 403, message: "Admins only." });
  }
  next();
}
const setFlash = (req, type, message) => {
  req.session.flash = { type, message };
}
export { attachUser, requireAuth, requireAdmin, setFlash };
