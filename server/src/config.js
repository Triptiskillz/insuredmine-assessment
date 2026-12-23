const number = (name, fallback) => {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
  return value;
};

export const config = {
  port: number('PORT', 4000),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27018/insuredmine',
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  cpuThreshold: number('CPU_THRESHOLD', 70),
  cpuCheckMs: number('CPU_CHECK_MS', 2000),
  cpuStrikes: number('CPU_STRIKES', 3),
  maxUploadMb: number('MAX_UPLOAD_MB', 20),
  webDir: process.env.WEB_DIR, // set when the API also serves the built web app
  enableCpuTest: process.env.ENABLE_CPU_TEST === 'true',
};
