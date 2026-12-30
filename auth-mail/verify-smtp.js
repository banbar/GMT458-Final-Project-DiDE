'use strict';
async function verifyGmail(settings, makeTransport = require('nodemailer').createTransport) {
  if (!settings || typeof settings.user !== 'string' ||
      !/^[A-Za-z0-9._%+-]+@gmail\.com$/i.test(settings.user) ||
      typeof settings.password !== 'string' || !/^[A-Za-z0-9]{16}$/.test(settings.password)) {
    throw Object.assign(new Error('Invalid setup input.'), { code: 'INPUT' });
  }
  const transport = makeTransport({ host: 'smtp.gmail.com', port: 587,
    secure: false, requireTLS: true, auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
    logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true });
  try { await transport.verify(); } finally { transport.close(); }
}

if (require.main === module) {
  (async () => {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (Buffer.byteLength(input) > 4096) throw Object.assign(new Error('Input too long.'), { code: 'INPUT' });
    }
    await verifyGmail(JSON.parse(input));
    console.log('SMTP_TEST_OK');
  })().catch(error => {
    const safe = ['INPUT', 'EAUTH', 'ESOCKET', 'ETIMEDOUT', 'EDNS', 'ECONNECTION'].includes(error.code) ? error.code : 'FAILED';
    console.error('SMTP_TEST_FAILED: ' + safe);
    process.exitCode = 1;
  });
}
module.exports = { verifyGmail };
