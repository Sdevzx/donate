import express from 'express';
import prisma from '../dbs.js'
import axios from 'axios';
import generatePayload from "promptpay-qr";
const router = express.Router();

router.post('/qrpromptpay', (req, res) => {
    try {
        const body = req.body

        if (!body || !body.amount) {
            return res.status(400).json({
                status: false,
                message: "Amount is required"
            })
        }

        const amount = parseFloat(body.amount);

        if (isNaN(amount) || amount <= 0) {
            return res.status(400).json({
                status: false,
                message: "Amount must be a positive number"
            })
        }
        if (amount > 10000) {
            return res.status(400).json({
                status: false,
                message: "Amount must be at most 10000"
            })
        }

        // Generate QR
        const qrPayload = generatePayload('004999189082778', { amount: amount });
        return res.status(200).json({
            status: true,
            qr: qrPayload
        })
        // if (!promptpaynumber) {
        //       return { error: "Promptpay number not configured." };
        //     }

    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({
                status: false,
                message: "Unauthorized: Token expired"
            })
        }
        console.error(err);
        return res.status(500).send("Internal server error")
    }
});

router.post('/verifySlip', async (req, res) => {
    try {

        const image = req.files?.image || req.file;

        if (!image) {
            return res.status(400).json({
                status: false,
                error: "No image provided."
            });
        }


        let buffer, imageName, imageType;
        if (req.files && req.files.image) {
            buffer = req.files.image.data;
            imageName = req.files.image.name;
            imageType = req.files.image.mimetype;
        }

        else if (req.file) {
            buffer = req.file.buffer;
            imageName = req.file.originalname;
            imageType = req.file.mimetype;
        }

        const base64Image = buffer.toString("base64");
        const imageData = `data:${imageType};base64,${base64Image}`;

        console.log("Image Name:", imageName);
        console.log("Image Type:", imageType);
        console.log("Image Size:", (buffer.length / 1024).toFixed(2), "KB");
        console.log("Base64 Preview:", imageData.substring(0, 100) + "...");

        const sliptoken = process.env.SLIPOK_APIKEY;
        console.log("SLIPTOKEN:", sliptoken);
        if (!sliptoken) {
            return res.status(500).json({ status: false, message: "API NOT CONFIGURED." });
        }


        const formData = new FormData();
        formData.append(
            "files",
            new Blob([buffer], { type: imageType }),
            imageName
        );
        formData.append('log', 'true');
        // const slipokId = await Settings.getSlipokId();
        const slipokId = process.env.SLIPOK_SLIPID;
        if (!slipokId) {
            return res.status(500).json({ status: false, message: "SlipID not configured." });
        }
        formData.append('log', "true");

        // const response = await axios.post(
        //     `https://api.slipok.com/api/line/apikey/${slipokId}`,
        //     formData,
        //     {
        //         headers: {
        //             "x-authorization": sliptoken,
        //         },
        //     }
        // );

        const response = {
            success: true,
            data: {
                success: true,
                message: '✅',
                language: null,
                transRef: '606104874276',
                sendingBank: '069',
                receivingBank: '',
                transDate: '20260302',
                transTime: '04:17:48',
                transTimestamp: '2026-03-01T21:17:48.000Z',
                sender: {
                    displayName: 'นาย ธีรพงศ์ ช',
                    name: 'MR. Thiraphong C',
                    proxy: [Object],
                    account: [Object]
                },
                receiver: {
                    displayName: 'นาย ธีรพงศ์ ช',
                    name: 'Mr. Thiraphong C',
                    proxy: [Object],
                    account: [Object]
                },
                amount: 1,
                paidLocalAmount: null,
                paidLocalCurrency: null,
                countryCode: 'TH',
                transFeeAmount: null,
                ref1: '',
                ref2: '',
                ref3: '',
                toMerchantId: '',
                qrcodeData: '00330006000001010306902126061048742765102TH910409EA'
            }
        };

        console.log("SlipOK Response:", response.data);

        if (!response.data || !response.data.success) {
            return res.status(400).json({
                status: false,
                message: response.data?.message || "Verification failed.",
            });
        }
        if (response.data.success) {
            // Validate required fields

            // const isReceiver = Checkreceiver(
            //     response.data.receiver
            // );
            if (!response.data.receiver) {
                return res.status(400).json({
                    status: false,
                    message: "Verification failed: Missing receiver information.",
                });
            }
            
            const amount = response.data.amount;

            const logSlip = await prisma.logslip.create({
                data: {

                    action: "verify-slip",
                    slipData: JSON.stringify(response.data),
                    slipType: "promptpay-slip",
                    slipSender: response.data.sender?.displayName || "Unknown",
                    slipAmount: amount,
                },
            });
            const topup = await prisma.topuplog.create({
                data: {
                    amount: amount,
                    method: "promptpay-slip",
                    status: "verified",
                    updatedAt: new Date(),
                },
            });

            return res.status(200).json({
                status: true,
                message: "สลิปถูกต้อง จำนวนเงิน " + amount + " บาท",
                id: topup.id,
                amount: amount,
            });

        }
        return res.status(400).json({
            status: false,
            message: "Verification failed",
        });
    } catch (error) {
        console.error("SlipOK Error:", error.response?.data || error.message);
        return res.status(500).json({
            status: false,
            message: error.response?.data?.message || error.message,
        });
    }
});

function createExpectedPartialName(fullName) {
    const parts = fullName.trim().split(/\s+/);


    if (parts.length < 2) {
        return fullName;
    }


    const firstNamePart = parts.slice(0, -1).join(" ");

    const lastName = parts[parts.length - 1];

    const lastNameInitial = lastName.charAt(0);

    return `${firstNamePart} ${lastNameInitial}`;
}

function verifyDisplayName(
    expectedFullName,
    apiDisplayName
) {
    if (!apiDisplayName) {
        return false;
    }

    const expectedPartialName =
        createExpectedPartialName(expectedFullName);

    return expectedPartialName.trim() === apiDisplayName.trim();
}
// function Checkreceiver(receiver) {
//     if (!receiver || !receiver.displayName) {
//         console.error("Invalid receiver data:", receiver);
//         return false;
//     }

//     const API_RESULT_NAME = receiver.displayName;
//     const FULL_NAME_IN_SYSTEM = process.env.REC_FULLNAME;

//     if (!FULL_NAME_IN_SYSTEM) {
//         console.error("REC_FULLNAME not configured in .env");
//         return false;
//     }

//     const isValid = verifyDisplayName(
//         FULL_NAME_IN_SYSTEM,
//         API_RESULT_NAME
//     );
//     console.log(
//         `Receiver check - Expected: "${FULL_NAME_IN_SYSTEM}", Got: "${API_RESULT_NAME}", Valid: ${isValid}`
//     );

//     return isValid;
//     // return { status: true, data: data };
// }

router.post('/truewalletredem', async (req, res) => {
    try {

        const body = req.body

        if (!body.voucher_code) {
            return res.status(400).json({
                status: false,
                message: "Voucher code is required"
            })
        }
        const result = await redeemvouchers(body.voucher_code);
        return res.status(200).json({
            status: true,
            data: result
        })
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({
                status: false,
                message: "Unauthorized: Token expired"
            })
        }
        console.error(err);
        return res.status(500).send("Internal server error")
    }

});

async function redeemvouchers(voucher_code) {
    voucher_code = voucher_code.replace('https://gift.truemoney.com/campaign/?v=', '');
    const phone_number = env.TRUEWALLET_NUMBER || '0841304976';
    let res;
    if (!/^[a-z0-9]*$/i.test(voucher_code)) {
        res = {
            status: 'FAIL',
            reason: 'Vouncher only allow English alphabets or numbers.'
        };
        return res;
    }
    if (voucher_code.length <= 0) {
        res = {
            status: 'FAIL',
            reason: 'Vouncher code cannot be empty.'
        };
        return res;
    }
    const data = {
        mobile: `${phone_number}`,
        voucher_hash: `${voucher_code}`
    };
    const response = await fetch(`https://gift.truemoney.com/campaign/vouchers/${voucher_code}/redeem`, {
        method: 'post',
        data: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
    })
        .catch((err) => {
            return err;
        });
    const resjson = response.data ? response.data : response.response.data;

    if (resjson.status.code == 'SUCCESS') {
        res = {
            amount: parseInt(resjson.data.voucher.redeemed_amount_baht)
        };
        return res;
    } else {
        res = {
            reason: resjson.status.message
        };
        return res;
    }
}

export default router;