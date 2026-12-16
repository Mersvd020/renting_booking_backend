// Email delivery is not configured yet. Codes are logged in development
// until an SMTP provider is wired in.
const sendVerificationCode = async (email: string, code: string, purpose: string) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(`[mail] ${purpose} code for ${email}: ${code}`);
  }
};

export { sendVerificationCode };
