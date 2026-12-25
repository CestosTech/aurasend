// Plain facts about AuraSend. The pages, the search data in the HTML and
// /llms.txt (for AI assistants) are all made from this one file, so they
// always say the same thing. Keep it true: change it when the app changes.

export type Guide = { steps: { title: string; text: string }[]; questions: { q: string; a: string }[] };

export const customerGuide: Guide = {
  steps: [
    { title: "Choose pickup and drop-off", text: "Say what you are sending, how big it is, and where it goes." },
    { title: "See the price first", text: "Compare motorbike, kekeh, car and van. The price you accept is the price you pay." },
    { title: "A nearby rider accepts", text: "We ask the best rider near the pickup. You see who is coming, their vehicle and the plate." },
    { title: "Follow it live", text: "Watch the rider on the map and share the tracking link with the person receiving it." },
  ],
  questions: [
    { q: "How do I send a parcel in Liberia?", a: "Open send.auralr.com, choose the pickup and drop-off, accept the price, and AuraSend finds a rider near the pickup. You can start without an account and sign up with Google once a rider is found." },
    { q: "How much does a delivery cost?", a: "The price depends on the distance, the vehicle and the size of the parcel. You see it in US dollars for every vehicle before you ask for a rider." },
    { q: "How do I pay?", a: "You pay the rider directly. Choose whether the sender pays at pickup or the recipient pays at drop-off." },
    { q: "What can I send?", a: "Documents, food that is already ordered or cooked, clothing, electronics and other parcels. A motorbike fits documents and small boxes, a kekeh fits several bags, a car suits fragile items, and a van or SUV takes bulky loads." },
    { q: "Can I track my delivery?", a: "Yes. You see the rider on the map with an arrival time, and you can send a tracking link to anyone. They don't need an account." },
    { q: "How do I know my parcel is safe?", a: "Aura checks every delivery company before its riders get jobs. You see who is coming, their vehicle and the plate, and you give the rider a 4-digit PIN at pickup. Company riders also need a 4-digit code to finish the drop-off. If something goes wrong with a company's rider, report it from the delivery and the company answers you there." },
    { q: "Where does AuraSend work?", a: "In Liberia. When you choose a pickup, the page shows whether a rider is free nearby." },
  ],
};

export const companyGuide: Guide = {
  steps: [
    { title: "Register your company", text: "Add your company's name, phone and address. Aura checks it before jobs start." },
    { title: "Add vehicles and riders", text: "Motorbikes, kekehs, cars and vans. Riders join from an invitation link." },
    { title: "Get and give out jobs", text: "Nearby jobs alert your riders, or you choose who goes. Add your own phone orders too." },
    { title: "Watch it all in one place", text: "Live map, deliveries, cash, fuel, maintenance and the cost of each vehicle." },
  ],
  questions: [
    { q: "What is AuraSend for delivery companies?", a: "It is an online control panel for delivery companies in Liberia. It brings delivery jobs to your riders and shows your vehicles, riders, orders and money on one screen." },
    { q: "How do I register my delivery company?", a: "Open delivery.auralr.com, sign in with Google and fill in your company's details. You can add vehicles and riders right away. Jobs start once Aura approves the company." },
    { q: "How do riders get jobs?", a: "The best free rider near the pickup is alerted on their phone and accepts. If you prefer, jobs come to you first and you pick the rider." },
    { q: "Can one rider carry several parcels?", a: "Yes. Group up to five of your own orders into one trip, and AuraSend works out the best order for the stops." },
    { q: "Can my customers order from my own website or app?", a: "Yes. Every approved company can use its own booking page, as a link or placed inside its website or app. Those orders go only to its own riders." },
    { q: "Can I track fuel and maintenance?", a: "Yes. Riders log fuel, maintenance and other expenses with a photo of the receipt. You approve them and see what each vehicle costs." },
    { q: "Can other people help me run it?", a: "Yes. Add managers and dispatchers by email. Dispatchers handle jobs but cannot change the company's settings." },
  ],
};
