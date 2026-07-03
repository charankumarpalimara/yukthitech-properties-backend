const bcrypt = require("bcrypt");
const Otp = require("../models/otp.model");
const axios = require("axios");

const generateOTP = () => {
    return Math.floor(1000 + Math.random() * 9000).toString();
};

exports.createOTP = async (mobile) => {
    await Otp.deleteMany({ mobile });
    console.log(mobile);
    let otp;
    if (mobile == "9999999999" || mobile == "7386569469") {
        otp = "1234";
    } else {
        otp = generateOTP();
    }
    let otpHash = otp; // Fixed for now as per your requirement
    await Otp.create({
        mobile,
        otpHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });
    let url;
    if (mobile !== "9999999999" && mobile !== "7386569469") {
     url = `https://smslogin.co/v3/api.php?username=SHERLA&apikey=c09b1bcc87d2de8a66bb&mobile=${mobile}&senderid=SHERLA&message=Welcome+to+Sherla+Properties.+Your+verification+OTP+is+${otp}.+Enter+this+code+to+continue+registration.+Do+not+share+it+with+anyone.&templateid=1707177918898665783`;
     let responce = await axios.get(url);
    }

    // console.log(responce);
    return otpHash;
};

exports.verifyOTP = async (mobile, userOtp) => {
    const record = await Otp.findOne({ mobile, otpHash: userOtp });

    if (!record) {
        throw new Error("Invalid OTP");
    }

    if (record.expiresAt < Date.now()) {
        await Otp.deleteOne({ _id: record._id });
        throw new Error("OTP expired");
    }

    await Otp.deleteOne({ _id: record._id });
    return true;
};

exports.resendOtp = async (mobile) => {
    // Delete old OTPs first
    await Otp.deleteMany({ mobile });
    console.log(mobile);
    let otp
    if (mobile == "9999999999" || mobile == "7386569469") {
        otp = "1234";
 
    } else {
        otp = generateOTP();
    }
    let url;
    if (mobile !== "9999999999" && mobile !== "7386569469") {
     url = `https://smslogin.co/v3/api.php?username=SHERLA&apikey=c09b1bcc87d2de8a66bb&mobile=${mobile}&senderid=SHERLA&message=Welcome+to+Sherla+Properties.+Your+verification+OTP+is+${otp}.+Enter+this+code+to+continue+registration.+Do+not+share+it+with+anyone.&templateid=1707177918898665783`;
     let responce = await axios.get(url);
    }
 
    // console.log(responce);
    await Otp.create({
        mobile,
        otpHash: otp,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    return otpHash;
};