import type {Metadata} from "next";
import AuthCard from "../../components/AuthCard";

// Kept out of search results: it took sitelink clicks that rarely converted.
export const metadata:Metadata={robots:{index:false,follow:true}};

export default function Login(){return <AuthCard mode="login"/>}
