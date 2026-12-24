import type { VehicleType } from "./send";

// A starting list for the vehicle form. Anything else can be typed in.
const BIKES = { Bajaj: ["Boxer BM 100", "Boxer BM 125", "Boxer BM 150", "Pulsar"], TVS: ["Star HLX 100", "Star HLX 125", "Star HLX 150", "Apache"], Apsonic: ["AP125", "AP150"], Haojue: ["HJ125", "HJ150"], Honda: ["ACE 125", "CG 125", "XL 125"], Yamaha: ["Crux", "YBR 125", "AG 100"], Suzuki: ["AX 100", "GN 125"], Lifan: ["LF125", "LF150"], KTM: [], Sanya: [] };
const KEKEHS = { Bajaj: ["RE", "Maxima"], TVS: ["King", "King Deluxe"], Piaggio: ["Ape"], Apsonic: [], Mahindra: ["Alfa"] };
const CARS = { Toyota: ["Corolla", "Camry", "Yaris", "Avensis", "Matrix"], Nissan: ["Almera", "Altima", "Sentra", "Sunny"], Honda: ["Accord", "Civic", "Fit"], Hyundai: ["Accent", "Elantra", "Sonata"], Kia: ["Cerato", "Picanto", "Rio"], Mazda: ["3", "6"], Ford: ["Focus", "Fusion"], Volkswagen: ["Golf", "Passat"], "Mercedes-Benz": ["C-Class", "E-Class"] };
const VANS = { Toyota: ["4Runner", "HiAce", "Highlander", "Hilux", "Land Cruiser", "Prado", "RAV4", "Sienna"], Nissan: ["Hardbody", "Navara", "Pathfinder", "Patrol", "Urvan", "X-Trail", "Xterra"], Mitsubishi: ["L200", "Montero", "Pajero"], Honda: ["CR-V", "Pilot"], Hyundai: ["H-1", "Santa Fe", "Tucson"], Kia: ["Sorento", "Sportage"], Ford: ["Escape", "Explorer", "Ranger", "Transit"], Jeep: ["Cherokee", "Grand Cherokee"], "Mercedes-Benz": ["Sprinter", "Vito"], Isuzu: ["D-Max"], Suzuki: ["Carry", "Vitara"] };
const LISTS: Record<VehicleType, Record<string, string[]>> = { motorbike: BIKES, kekeh: KEKEHS, taxi: CARS, suv: VANS };

export const makesFor = (type: VehicleType) => Object.keys(LISTS[type]);
export const modelsFor = (type: VehicleType, make: string) => LISTS[type][make] ?? [];
export const COLOURS = ["Black", "Blue", "Brown", "Gold", "Green", "Grey", "Orange", "Red", "Silver", "White", "Yellow"];
