import fs from "fs";
import path, { dirname } from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ✅ Load environment variables
dotenv.config({ path: path.resolve(__dirname, "../.env") });

if (!process.env.MONGO_URI) {
  console.error("❌ MONGO_URI is missing in .env");
  process.exit(1);
}

// 1️⃣ MongoDB Connection
await mongoose.connect(process.env.MONGO_URI);
console.log("✅ MongoDB Connected");

// 2️⃣ Schema
const messageSchema = new mongoose.Schema({
  waId: String, // Always user's number
  senderName: String,
  messageId: String,
  messageBody: String,
  direction: String,
  status: { type: String, default: "sent" },
  timestamp: Date
});
const ProcessedMessage = mongoose.model("processed_messages", messageSchema);

// 3️⃣ Folder Path
const folderPath = "./whatsapp_payloads";

// 4️⃣ Process JSON Files
const files = fs.readdirSync(folderPath);

for (const file of files) {
  const filePath = path.join(folderPath, file);
  const rawData = fs.readFileSync(filePath, "utf8");
  const payload = JSON.parse(rawData);

  const changeValue = payload.metaData?.entry?.[0]?.changes?.[0]?.value || {};
  const businessNumber = changeValue.metadata?.display_phone_number;

  // 📩 MESSAGE PAYLOAD
  if (changeValue.messages) {
    for (const msg of changeValue.messages) {
      
      // ✅ Correct waId logic
      let waId;
      if (msg.from !== businessNumber) {
        // Incoming message (from user)
        waId = msg.from;
      } else {
        // Outgoing message (from business) → use recipient
        waId = msg.to || changeValue.contacts?.[0]?.wa_id || changeValue.statuses?.[0]?.recipient_id;
      }

      await ProcessedMessage.updateOne(
        { messageId: msg.id },
        {
          $setOnInsert: {
            messageId: msg.id,
            waId,
            senderName: changeValue.contacts?.[0]?.profile?.name || "Unknown",
            messageBody: msg.text?.body || "",
            direction: msg.from === businessNumber ? "outgoing" : "incoming",
            status: "sent",
            timestamp: new Date(parseInt(msg.timestamp) * 1000)
          }
        },
        { upsert: true }
      );
      console.log(`✅ Inserted message for ${waId}: ${msg.text?.body}`);
    }
  }

  // 📤 STATUS PAYLOAD
  if (changeValue.statuses) {
    for (const status of changeValue.statuses) {
      await ProcessedMessage.updateOne(
        { messageId: status.id },
        { $set: { status: status.status } }
      );
      console.log(`🔄 Updated status of ${status.id} to ${status.status}`);
    }
  }
}

console.log("🎯 Processing Complete!");
mongoose.connection.close();
