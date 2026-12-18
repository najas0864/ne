export const isAdmin = (user) => !!user && user.role === "admin";
const idOf = (value) => String(value && value._id ? value._id : value);
export const isOwner = (user, ownerRef) => !!user && !!ownerRef && String(user._id) === idOf(ownerRef);
export const canViewRecipe = (recipe, user) =>
  !recipe.hidden || isAdmin(user) || isOwner(user, recipe.author);

export const canViewReview = (review, user) =>
  !review.hidden || isAdmin(user) || isOwner(user, review.author);

export const reviewVisibilityFilter = (user) => {
  if (isAdmin(user)) return {};
  const visible = [{ hidden: { $ne: true } }];
  if (user) visible.push({ author: user._id });
  return { $or: visible };
};

export const safeNext = (value, fallback = "/") =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : fallback;
