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

        // Use transaction to ensure all queries use same connection and release properly
        const result = await prisma.$transaction(async (tx) => {
            const Topupid = await tx.topuplog.findFirst({
                where: {
                    id: donateData.id
                }
            });
            
            if (!Topupid) {
                throw new Error('NOT_FOUND_TOPUP');
            }

            // Validate amount
            const donateAmount = parseFloat(donateData.amount);
            if (Topupid.amount !== donateAmount) {
                throw new Error('AMOUNT_MISMATCH');
            }

            const donateExists = await tx.donation.findFirst({
                where: {
                    id: donateId
                }
            });

            if(donateExists) {
                throw new Error('DUPLICATE_DONATION');
            }

            // Create donation record
            const donationRecord = await tx.donation.create({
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

            return { Topupid, donationRecord };
        }, {
            timeout: 15000,
            maxWait: 20000
        });

        // Prepare websocket data
        const websocketData = {
            type: 'donation',
            id: donateId,
            data: donateData,
            timestamp: new Date().toISOString()
        };

        // Add to queue
        donationQueue.push(websocketData);
        console.log(`Added to queue: ${donateId}, Queue length: ${donationQueue.length}`);
        
        // Process queue
        processDonationQueue(req.app);

        
        res.status(200).json({
            status: true,
            message: 'Donation received and broadcasted',
            id: donateId,
            data: donateData
        });

    } catch (error) {
        console.error('Error processing donation:', error);
        
        // Handle specific transaction errors
        if (error.message === 'NOT_FOUND_TOPUP') {
            return res.status(200).json({
                status: false,
                message: 'Not Have Topup ID',
            });
        }
        
        if (error.message === 'AMOUNT_MISMATCH') {
            return res.status(200).json({
                status: false,
                message: 'Amount does not match'
            });
        }
        
        if (error.message === 'DUPLICATE_DONATION') {
            return res.status(200).json({
                status: false,
                message: 'Duplicate Donation ID',
            });
        }
        
        res.status(500).json({
            status: false,
            message: 'Internal server error'
        });
    }
});

export default router;