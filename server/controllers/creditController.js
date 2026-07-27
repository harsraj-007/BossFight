const creditService = require ("../services/creditService");

const getCredits = async(req,res) => {
    try{
        const credits = await creditService.getCredits(req.user.userId);

        res.json({credits});

    }

    catch(error){
        console.log(error);

        req.status(404).json({
            error: "Failed to fetch creits"
        });

    }
};

module.exports = {
    getCredits,
}