// Additional Spain-focused employers from
// https://github.com/pugarte7/spanish-top-tech-companies (data/boards.json,
// CC BY-SA 4.0). The source project and this adapted list are attributed here
// so downstream deployments retain the required attribution.

export type SpainTopTechExtraBoard = {
  token: string;
  company: string;
  country?: string;
  spainTopTech: true;
  regional: true;
};

const board = (
  token: string,
  company: string,
  country?: string,
): SpainTopTechExtraBoard => ({
  token,
  company,
  ...(country ? { country } : {}),
  spainTopTech: true,
  regional: true,
});

// Public SmartRecruiters Posting API. `country=es` is kept where the upstream
// board specifies it, which avoids downloading and writing unrelated offices.
// T-Systems appeared twice upstream with the same board token, so it is kept
// once to preserve the jobs (source, external_id) uniqueness constraint.
export const spainTopTechSmartRecruitersBoards: SpainTopTechExtraBoard[] = [
  board("AFRY", "AFRY", "es"),
  board("ALTEN", "ALTEN", "es"),
  board("BoschGroup", "Bosch", "es"),
  board("CheckPointSoftwareTechnologies2", "Check Point Software Technologies", "es"),
  board("Cint", "Cint", "es"),
  board("DeliveryHero", "Delivery Hero", "es"),
  board("Devoteam", "Devoteam", "es"),
  board("ecovadis", "EcoVadis"),
  board("Experian", "Experian", "es"),
  board("housingcom", "Housing.com", "es"),
  board("IFS1", "IFS", "es"),
  board("Inetum2", "Inetum", "es"),
  board("lastminutecom", "lastminute.com", "es"),
  board("libertymutual", "Liberty Mutual", "es"),
  board("Mirantis", "Mirantis", "es"),
  board("ni", "Miratech", "es"),
  board("Nagarro1", "Nagarro", "es"),
  board("Nexthink", "Nexthink", "es"),
  board("NielsenIQ", "NielsenIQ", "es"),
  board("oneclick-ui", "Scalian", "es"),
  board("sii", "SII Services", "es"),
  board("SopraSteria1", "Sopra Steria"),
  board("Sportradar", "Sportradar", "es"),
  board("SQLI1", "SQLI", "es"),
  board("T-SystemsIberia", "T-Systems Iberia", "es"),
  board("Talan", "Talan", "es"),
  board("Ubisoft2", "Ubisoft", "es"),
  board("Version1", "Version 1", "es"),
  board("X", "X", "es"),
];

// Official public Workable account feed. Region filtering is applied after
// downloading because this endpoint does not accept a country parameter.
export const spainTopTechWorkableBoards: SpainTopTechExtraBoard[] = [
  board("applus", "Applus+"),
  board("arcelormittal", "ArcelorMittal"),
  board("bmat", "BMAT"),
  board("loopme", "Chartboost"),
  board("civica", "Civica"),
  board("claranet", "Claranet"),
  board("cloudlinux-1", "CloudLinux"),
  board("codurance", "Codurance"),
  board("derivco", "Derivco"),
  board("dnv", "DNV"),
  board("exoticca", "Exoticca"),
  board("frontiersmedia", "Frontiers"),
  board("global-payments", "Global Payments"),
  board("huggingface", "Hugging Face"),
  board("iav-automotive-engineering", "IAV"),
  board("ingrammicro", "Ingram Micro"),
  board("intetics-2", "Intetics"),
  board("kantox", "Kantox"),
  board("kingmakers", "KingMakers"),
  board("libertexgroup", "Libertex"),
  board("newstore", "NewStore"),
  board("omnipresent", "Omnipresent"),
  board("plainconcepts", "Plain Concepts"),
  board("power-factors", "Power Factors"),
  board("pricehubble", "PriceHubble"),
  board("qorvo", "Qorvo"),
  board("spglobal", "S&P Global"),
  board("tyk-technologies", "Tyk"),
  board("unit4", "Unit4"),
  board("virtusa", "Virtusa"),
];
