import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 4000;

createApp().listen(PORT, () => {
  console.log(`Room booking API listening on http://localhost:${PORT}`);
  console.log('Demo login: demo@office.test / demo123');
});
