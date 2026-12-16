import "dotenv/config"
import cors from "cors";
import type { Request,Response,RequestHandler } from "express";
// import {globalError_Middleware} from "./middleware/error_middleware.ts";
import { global_errorHandler } from "./middleware/response_hanlder.ts";
import express from "express";
import helmet from "helmet";
import cookieParser from 'cookie-parser';
import rateLimit from "express-rate-limit";


const app = express();
app.set("trust proxy", 1);
const port = process.env.PORT;

//////////////////////security
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }, // Allows frontend to load images
  })
)

app.use(
  cors({
    origin: process.env.FRONTEND_URL?.split(","), // Supports "http://localhost:3000,https://your-prod-site.com"
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json());




app.get("/",(req:Request,res:Response)=>{

    res.status(200).send(`<style>body{background:gray} h1{color:white}</style><h1> house backend: </h1></br><a href=${`${process.env.BASE_URL!}/health`}>health check</a>`);
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});




app.use(global_errorHandler);
app.listen(port,()=>console.log(`server is running on port:${port}`));
