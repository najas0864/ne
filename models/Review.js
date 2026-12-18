import { Schema, model } from "mongoose";

const replySchema = new Schema({
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, trim: true, maxlength: 1000 },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const reviewSchema = new Schema({
  recipe: { type: Schema.Types.ObjectId, ref: "Recipe", required: true, index: true },
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  body: { type: String, required: true, trim: true, maxlength: 2000 },
  replies: [replySchema],
  hidden: { type: Boolean, default: false, index: true },
  hiddenAt: { type: Date, default: null },
  hiddenBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  editedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});
reviewSchema.index({ recipe: 1, author: 1 }, { unique: true });
const Review = model("Review", reviewSchema);
export default Review;
