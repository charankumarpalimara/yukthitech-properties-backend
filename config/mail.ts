const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});


const sendEmail = async (to: string, subject: string, text: string) => {
    try {
        await transporter.sendMail({
            from: `"Sherla Properties" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
        });
    } catch (error: unknown) {
        console.error("Email error:", error);
        throw error;
    }
};

module.exports = { sendEmail };