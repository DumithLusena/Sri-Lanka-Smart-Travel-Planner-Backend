'use strict';

const nodemailer = require('nodemailer');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

let transport;

function getTransport() {
  if (!transport) {
    const { host, port, user, password } = config.mail;
    transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass: password },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
  }
  return transport;
}

function assertAvailable() {
  if (!config.mail.isConfigured && config.isProduction) {
    throw new ApiError(503, 'EMAIL_UNAVAILABLE', 'Password reset emails are not configured on the server');
  }
}

async function sendPasswordResetCode(email, code) {
  if (!config.mail.isConfigured) {
    console.warn(`[mail] SMTP is not configured. Password reset code for ${email}: ${code}`);
    return;
  }
  try {
    await getTransport().sendMail({
      from: config.mail.from,
      to: email,
      subject: 'Your Lanka Planner password reset code',
      text: [
        `Your password reset code is ${code}.`,
        'It expires in 3 minutes.',
        'If you did not ask to reset your password, you can ignore this email.',
      ].join('\n\n'),
    });
  } catch (err) {
    console.error('[mail] could not send the password reset code:', err.message);
    throw new ApiError(502, 'EMAIL_SEND_FAILED', 'Could not send the email. Please try again.');
  }
}

module.exports = { assertAvailable, sendPasswordResetCode };
