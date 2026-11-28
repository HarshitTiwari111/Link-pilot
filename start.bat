@echo off
title LinkPilot
cd /d "%~dp0"

echo ==== LinkPilot ====

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js install nahi hai. https://nodejs.org se LTS version install karo.
  pause
  exit /b
)

sc query MongoDB >nul 2>nul
if not errorlevel 1 net start MongoDB >nul 2>nul

call npm install --prefix server --no-audit --no-fund
node server\scripts\ensure-env.js

if not exist "client\dist\index.html" (
  call npm install --prefix client
  call npm run build --prefix client
)

rem Local login: admin / Admin@12345 (set once)
if not exist "server\.local-login-done" (
  more +41 "%~f0" > "server\scripts\local-login.mjs"
  pushd server
  node scripts\local-login.mjs
  popd
)

echo.
echo Login:  username = admin   password = Admin@12345
echo Browser: http://localhost:5000   (is window ko band mat karna)
echo.
start "" http://localhost:5000
cd server
call npm start
pause
exit /b
import 'dotenv/config';
import fs from 'node:fs';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/linkpilot', { serverSelectionTimeoutMS: 8000 });
} catch {
  console.log('[X] MongoDB nahi chal raha. MongoDB start karo (Services > MongoDB Server > Start), phir start.bat dobara chalao.');
  process.exit(1);
}
const users = mongoose.connection.collection('users');
const set = {
  passwordHash: await bcrypt.hash('Admin@12345', 12), role: 'admin', failedLogins: 0, lockUntil: null,
  twoFactorEnabled: false, twoFactorSecret: '', twoFactorPending: '',
};
const u = await users.findOne({ username: 'admin' });
if (u) await users.updateOne({ _id: u._id }, { $set: set, $inc: { tokenVersion: 1 } });
else await users.insertOne({ name: 'Admin', username: 'admin', tokenVersion: 0, knownDevices: [], createdAt: new Date(), updatedAt: new Date(), ...set });
await mongoose.disconnect();

let env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
env = /^REQUIRE_ADMIN_2FA=.*$/m.test(env) ? env.replace(/^REQUIRE_ADMIN_2FA=.*$/m, 'REQUIRE_ADMIN_2FA=false') : `${env}\nREQUIRE_ADMIN_2FA=false\n`;
fs.writeFileSync('.env', env);
fs.writeFileSync('.local-login-done', new Date().toISOString());
console.log('Local login ready: admin / Admin@12345');
