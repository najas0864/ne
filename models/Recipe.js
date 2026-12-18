import { Schema, model } from "mongoose";

const recipeSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 1500 },
  ingredients: [{ type: String, trim: true }],
  instructions: { type: String, required: true, trim: true, maxlength: 10000 },
  category: { type: String, enum: ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack", "Drinks", "Other"], default: "Other" },
  prepMinutes: { type: Number, min: 0, max: 1440, default: 0 },
  cookMinutes: { type: Number, min: 0, max: 1440, default: 0 },
  image: { type: String, default: "" },
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  hidden: { type: Boolean, default: false, index: true },
  hiddenAt: { type: Date, default: null },
  hiddenBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  createdAt: { type: Date, default: Date.now }
});
recipeSchema.index({ title: "text", description: "text", ingredients: "text" });
const Recipe = model("Recipe", recipeSchema);
export default Recipe;
