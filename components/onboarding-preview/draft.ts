export type Draft = {
  answers: Record<number,string>; titles:string[]; countries:string[]; city:string; country:string; salaryMin:number; salaryMax:number; currency:string;
  offerEmails:boolean; offerDecisionAt:string; industry:string; authorizationDetail:string;
  excluded:string; letters:Partial<Record<"es"|"en",string>>; jobIndex:number; decision:"like"|"maybe"|"none"|null;
  reviewedJobId:string|null; analysisSkipped:boolean;
};
export const blankDraft:Draft = {
  answers:{},titles:[],countries:[],city:"",country:"",salaryMin:40000,salaryMax:80000,currency:"EUR",offerEmails:false,
  offerDecisionAt:"",industry:"",authorizationDetail:"",excluded:"",letters:{},jobIndex:0,decision:null,
  reviewedJobId:null,analysisSkipped:false,
};
function database():Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const request=indexedDB.open("landeo-onboarding-preview",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("drafts");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
export async function readDraft(experiment=false) {
  const db=await database();
  return new Promise<{draft:Draft;step:number;resume?:File|null}|undefined>((resolve,reject)=>{
    const transaction=db.transaction("drafts","readonly");
    const request=transaction.objectStore("drafts").get(experiment?"onboarding-ab-v1-a":"variant-b");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    transaction.oncomplete=()=>db.close();
  });
}
export async function storeDraft(draft:Draft, step:number, experiment=false, resume:File|null=null) {
  const db=await database();
  return new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction("drafts","readwrite");
    transaction.objectStore("drafts").put(experiment?{draft,step,resume}:{draft,step},experiment?"onboarding-ab-v1-a":"variant-b");
    transaction.oncomplete=()=>{db.close();resolve();};
    transaction.onabort=()=>{db.close();reject(transaction.error);};
  });
}

export async function clearExperimentDraft() {
  const db=await database();
  return new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction("drafts","readwrite");
    transaction.objectStore("drafts").delete("onboarding-ab-v1-a");
    transaction.oncomplete=()=>{db.close();resolve();};
    transaction.onabort=()=>{db.close();reject(transaction.error);};
  });
}
