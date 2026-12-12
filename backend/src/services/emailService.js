const sendPasswordResetEmail = async (email, resetUrl) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.PASSWORD_RESET_FROM;

  if (!apiKey || !from) {
    const error = new Error('Password reset email is not configured');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Reset your SpendWise password',
      text: `We received a request to reset your SpendWise password. Use this link within 30 minutes:\n\n${resetUrl}\n\nIf you did not request a reset, you can ignore this email.`,
      html: `<p>We received a request to reset your SpendWise password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request a reset, you can ignore this email.</p>`
    })
  });

  if (!response.ok) {
    const error = new Error(`Password reset email provider returned ${response.status}`);
    error.code = 'EMAIL_DELIVERY_FAILED';
    throw error;
  }
};

module.exports = { sendPasswordResetEmail };
