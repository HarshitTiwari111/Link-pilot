// Shows all usernames, or sets a new password for one user (also unlocks the account).
//   node scripts/reset-password.js                      -> list users
//   node scripts/reset-password.js <username> <password> -> set new password
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const [username, password] = process.argv.slice(2);
try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/linkpilot', { serverSelectionTimeoutMS: 5000 });
} catch {
  console.log('MongoDB is not running. Start MongoDB (or run start.bat) and try again.');
  process.exit(1);
}
const users = mongoose.connection.collection('users');

if (!username) {
  const list = await users.find().sort({ _id: 1 }).toArray();
  if (!list.length) console.log('No users yet. Open http://localhost:5000 and create the first account.');
  for (const u of list) console.log(`  username: ${u.username || u.email}   role: ${u.role}   name: ${u.name}`);
} else if (!password || password.length < 8) {
  console.log('Password must be at least 8 characters.');
} else {
  const u = await users.findOne({ username: username.toLowerCase() });
  if (!u) {
    console.log(`No user "${username}".`);
  } else {
    await users.updateOne(
      { _id: u._id },
      { $set: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockUntil: null }, $inc: { tokenVersion: 1 } }
    );
    await mongoose.connection.collection('sessions').updateMany({ user: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    console.log(`Password changed for "${u.username}". Account unlocked. Sign in with the new password.`);
  }
}
await mongoose.disconnect();
