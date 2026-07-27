const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({

    name:{
        type: String,
        required: true
    },

    email:{
        type: String,
        required: true,
        unique: true,
    },

    password: {
        type: String,
        required: true 
    },

    credits: {
        type : Number,
        default : 30
    }


});

const User = mongoose.model(
    "User",
    userSchema,
);

module.exports = User;

