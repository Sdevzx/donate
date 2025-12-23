import express from 'express';
import prisma from '../dbs.js'
const router = express.Router();


const donationQueue = [];
let isProcessing = false;


async function processDonationQueue(app) {
    if (isProcessing || donationQueue.length === 0) {
        return;
    }
    
    isProcessing = true;
    const donation = donationQueue.shift(); 
    
    console.log(`Processing donation from queue: ${donation.id}`);
    
    
    app.locals.latestDonation = donation;
    
    
    if (app.locals.wss) {
        app.locals.wss.clients.forEach(client => {
            if (client.readyState === 1) { 
                client.send(JSON.stringify(donation));
            }
        });
    }
    
    
    setTimeout(() => {
        isProcessing = false;
        processDonationQueue(app); 
    }, 12000);
}


router.post('/', async (req, res) => {
    try {
        const donateData = req.body;
        const donateId = donateData.id || `donate_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        if (!donateData.name) {
            return res.status(200).json({
                status: false,
                message: 'Not Have Name',
            });
        }

        if (!donateData.id) {
            return res.status(200).json({
                status: false,
                message: 'Not Have Topup ID in request',
            });
        }

        const Topupid = await prisma.topuplog.findFirst({
            where: {
                id: donateData.id
            }
        });
        
        if (!Topupid) {
            return res.status(200).json({
                status: false,
                message: 'Not Have Topup ID',
            });
        }

        
        const donateAmount = parseFloat(donateData.amount);
        if (Topupid.amount !== donateAmount) {
            return res.status(200).json({
                status: false,
                message: 'Amount does not match',
                topupAmount: Topupid.amount,
                requestedAmount: donateAmount
            });
        }

        const donateExists = await prisma.donation.findFirst({
            where: {
                id: donateId
            }
        });

        if(donateExists) {
            return res.status(200).json({
                status: false,
                message: 'Duplicate Donation ID',
            });
        }

        
        const websocketData = {
            type: 'donation',
            id: donateId,
            data: donateData,
            timestamp: new Date().toISOString()
        };

        
        donationQueue.push(websocketData);
        console.log(`Added to queue: ${donateId}, Queue length: ${donationQueue.length}`);
        
        
        processDonationQueue(req.app);

        const donationRecord = await prisma.donation.create({
            data: {
                id: donateId,
                name: donateData.name,
                message: donateData.message || '',
                amount: donateData.amount || 0,
                topupId: Topupid.id,
                method: donateData.method || 'unknown',
                status: 'donated',
                updatedAt: new Date(),
            }
        });

        
        res.status(200).json({
            status: true,
            message: 'Donation received and broadcasted',
            id: donateId,
            data: donateData
        });

    } catch (error) {
        console.error('Error processing donation:', error);
        res.status(500).json({
            status: false,
            message: 'Internal server error'
        });
    }
});

export default router;