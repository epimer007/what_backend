import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path, { dirname } from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
dotenv.config({ path: path.resolve(__dirname, "../.env") });


// 1️⃣ Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Connected to MongoDB:", mongoose.connection.name))
  .catch(err => console.error("❌ MongoDB connection error:", err));

// 2️⃣ Schema
const messageSchema = new mongoose.Schema({
  waId: String,
  senderName: String,
  messageId: String,
  messageBody: String,
  direction: String,
  status: String,
  timestamp: Date
});
const ProcessedMessage = mongoose.model("processed_messages", messageSchema);


// 3️⃣ GET Conversations (Grouped by waId)
app.get("/conversations", async (req, res) => {
  try {
    const conversations = await ProcessedMessage.aggregate([
      { $sort: { timestamp: -1 } }, // Sort newest first
      {
        $group: {
          _id: "$waId",
          senderName: { $first: "$senderName" },
          lastMessage: { $first: "$messageBody" },
          lastTimestamp: { $first: "$timestamp" },
          lastStatus: { $first: "$status" }
        }
      },
      { $sort: { lastTimestamp: -1 } }
    ]);
    res.json(conversations);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch conversations" });
  }
});

// 4️⃣ GET Messages for a waId
app.get("/messages/:waId", async (req, res) => {
  try {
    const waIdParam = req.params.waId.trim();
    const messages = await ProcessedMessage.find({
      waId: { $regex: `^${waIdParam}$`, $options: "i" }
    }).sort({ timestamp: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

// 5️⃣ POST New Message (Storage Only)
app.post("/messages", async (req, res) => {
  try {
    const { waId, senderName, messageBody, direction } = req.body;
    const newMsg = await ProcessedMessage.create({
      waId,
      senderName,
      messageId: `local_${Date.now()}`,
      messageBody,
      direction,
      status: "sent",
      timestamp: new Date()
    });
    res.status(201).json(newMsg);
  } catch (err) {
    res.status(500).json({ error: "Failed to send message" });
  }
});

// 6️⃣ Start Server
const PORT=3000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
