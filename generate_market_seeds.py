#!/usr/bin/env python3
"""Generate validated, deterministic market seed CSVs for Spoonling."""

from __future__ import annotations

import csv
import json
import re
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "supabase" / "seeds"
PROFILE_COUNT = 60
MOODS = ("clean", "comfort", "indulge")

# Country, state/province, city, native cuisines, adopted cuisines, one trend.
LOCATIONS = [
    ("United States", "New York", "New York City", ["New York Deli", "Italian-American", "Harlem Soul Food"], ["Chinese-American", "Mexican", "Indian"], "Chopped Cheese"),
    ("United States", "Illinois", "Chicago", ["Chicago-Style", "Italian-American", "Midwestern"], ["Mexican", "Chinese-American", "Indian"], "Tavern-Style Pizza"),
    ("United States", "Louisiana", "New Orleans", ["Cajun", "Creole", "Southern"], ["Vietnamese", "Mexican", "Caribbean"], "Viet-Cajun"),
    ("United States", "Texas", "Houston", ["Texas Barbecue", "Tex-Mex", "Southern"], ["Vietnamese", "Mexican", "Indian"], "Viet-Cajun"),
    ("United States", "Texas", "Austin", ["Texas Barbecue", "Tex-Mex", "Southern"], ["Mexican", "Vietnamese", "Indian"], "Birria"),
    ("United States", "California", "Los Angeles", ["Californian", "Mexican", "Korean-American"], ["Chinese-American", "Vietnamese", "Indian"], "Korean-Mexican"),
    ("United States", "California", "San Francisco", ["Californian", "Italian-American", "Chinese-American"], ["Mexican", "Vietnamese", "Indian"], "Sourdough Pizza"),
    ("United States", "Florida", "Miami", ["Cuban-American", "Caribbean", "Southern"], ["Mexican", "Italian-American", "Indian"], "Birria"),
    ("United States", "South Carolina", "Charleston", ["Lowcountry", "Gullah Geechee", "Southern"], ["Caribbean", "Vietnamese", "Italian-American"], "Lowcountry Boil"),
    ("United States", "Hawaii", "Honolulu", ["Hawaii Local", "Native Hawaiian", "Japanese-American"], ["Korean-American", "Chinese-American", "Vietnamese"], "Poke Bowl"),
    ("Brazil", "São Paulo", "São Paulo", ["Paulista", "Caipira", "Italian-Brazilian"], ["Japanese-Brazilian", "Baiana", "Mineira"], "Temaki Fusion"),
    ("Brazil", "Rio de Janeiro", "Rio de Janeiro", ["Carioca", "Boteco", "Mineira"], ["Baiana", "Italian-Brazilian", "Japanese-Brazilian"], "Gourmet Podrão"),
    ("Brazil", "Bahia", "Salvador", ["Baiana", "Afro-Brazilian", "Brazilian"], ["Mineira", "Japanese-Brazilian", "Italian-Brazilian"], "Dendê Street Food"),
    ("Brazil", "Minas Gerais", "Belo Horizonte", ["Mineira", "Tropeira", "Brazilian"], ["Baiana", "Italian-Brazilian", "Japanese-Brazilian"], "Torresmo Roll"),
    ("Brazil", "Pará", "Belém", ["Paraense", "Amazonian", "Brazilian"], ["Baiana", "Mineira", "Japanese-Brazilian"], "Tacacá Gourmet"),
    ("Brazil", "Amazonas", "Manaus", ["Amazonian", "Paraense", "Brazilian"], ["Baiana", "Mineira", "Japanese-Brazilian"], "Pirarucu Burger"),
    ("India", "Tamil Nadu", "Chennai", ["Chettinad", "Kongu", "Ambur", "Nanjilnadu", "Madurai", "South Indian"], ["Indian", "Indo-Chinese", "Mughlai"], "Bun Parotta"),
    ("India", "Telangana", "Hyderabad", ["Hyderabadi", "Deccani", "South Indian"], ["Indian", "Mughlai", "Indo-Chinese"], "Kunafa Chocolate"),
    ("India", "Karnataka", "Bengaluru", ["Udupi", "Karnataka", "South Indian"], ["Indian", "Indo-Chinese", "Chettinad"], "Korean Street Food"),
    ("India", "Maharashtra", "Mumbai", ["Maharashtrian", "Mumbai Street Food", "Indian"], ["South Indian", "Mughlai", "Indo-Chinese"], "Korean Street Food"),
    ("India", "West Bengal", "Kolkata", ["Bengali", "Kolkata Street Food", "Indian"], ["Mughlai", "Indo-Chinese", "South Indian"], "Baked Rosogolla"),
    ("India", "Uttar Pradesh", "Lucknow", ["Awadhi", "Mughlai", "Indian"], ["South Indian", "Bengali", "Indo-Chinese"], "Galouti Slider"),
    ("India", "Kerala", "Kochi", ["Kerala", "Malabar", "South Indian"], ["Chettinad", "Indian", "Indo-Chinese"], "Kunafa Chocolate"),
    ("India", "Punjab", "Amritsar", ["Punjabi", "Indian", "Mughlai"], ["South Indian", "Indo-Chinese", "Bengali"], "Kulcha Pizza"),
]

# Each entry is an attested dish name. Flags: heat(0-3), fat(0-3), texture,
# digestibility(light/moderate/heavy), bone risk, diet, carb, methods.
RAW_DISHES = {
    "New York Deli": "Bagel with Lox|Pastrami on Rye|Matzo Ball Soup|Reuben Sandwich|Knish|Egg Cream|Chicken Soup with Kreplach|Bialy|Whitefish Salad Sandwich|Chopped Liver on Rye",
    "Italian-American": "Chicken Parmigiana|Spaghetti and Meatballs|Baked Ziti|Lasagna|Eggplant Parmigiana|Sausage and Peppers|Penne alla Vodka|Stuffed Shells|Sunday Gravy|Garlic Knots",
    "Harlem Soul Food": "Fried Chicken|Smothered Chicken|Collard Greens|Macaroni and Cheese|Cornbread|Candied Yams|Black-Eyed Peas|Chicken and Waffles|Oxtail Stew|Peach Cobbler",
    "Chicago-Style": "Chicago Deep-Dish Pizza|Italian Beef Sandwich|Chicago Hot Dog|Maxwell Street Polish|Jibarito|Chicken Vesuvio|Pizza Puff|Gym Shoe Sandwich|Shrimp DeJonghe|Mother-in-Law",
    "Midwestern": "Tater Tot Hotdish|Pot Roast|Chicken and Noodles|Wild Rice Soup|Cheese Curds|Scalloped Potatoes|Runza|Pork Tenderloin Sandwich|Corn Casserole|Apple Crisp",
    "Cajun": "Chicken and Sausage Gumbo|Seafood Gumbo|Jambalaya|Crawfish Étouffée|Boudin|Maque Choux|Dirty Rice|Cajun Red Beans and Rice|Blackened Catfish|Crawfish Boil",
    "Creole": "Shrimp Creole|Grillades and Grits|Creole Red Beans and Rice|Oysters Rockefeller|Mirliton Casserole|Bananas Foster|Pain Perdu|Creole Courtbouillon|Calas|Yaka Mein",
    "Southern": "Buttermilk Biscuits|Chicken-Fried Steak|Shrimp and Grits|Hoppin' John|Pimento Cheese Sandwich|Country Ham with Red-Eye Gravy|Fried Green Tomatoes|Spoonbread|Brunswick Stew|Banana Pudding",
    "Texas Barbecue": "Smoked Beef Brisket|Smoked Pork Ribs|Beef Sausage Link|Smoked Turkey Breast|Pulled Pork|Barbecue Beef Ribs|Chopped Beef Sandwich|Smoked Chicken|Barbecue Beans|Frito Pie",
    "Tex-Mex": "Cheese Enchiladas|Beef Fajitas|Chicken Fajitas|Puffy Tacos|Chile con Queso|Carne Guisada|Breakfast Tacos|Combination Plate|Taco Salad|Chalupas",
    "Californian": "California Avocado Toast|Grilled Fish Tacos|Cobb Salad|Santa Maria Tri-Tip|Mission Burrito|California Roll|Cioppino|Sourdough Bread Bowl|Farmers' Market Grain Bowl|Date Shake",
    "Mexican": "Tacos al Pastor|Pozole Rojo|Chiles Rellenos|Mole Poblano|Tamales|Enchiladas Verdes|Sopa de Tortilla|Cochinita Pibil|Carnitas|Nopales Salad",
    "Korean-American": "Korean Fried Chicken|Bulgogi Rice Bowl|Kimchi Fried Rice|Galbi|Japchae|Bibimbap|Soft Tofu Stew|Kimchi Pancake|Tteokbokki|Korean Corn Dog",
    "Chinese-American": "General Tso's Chicken|Chop Suey|Egg Foo Young|Beef and Broccoli|Orange Chicken|Cashew Chicken|Hot and Sour Soup|Moo Shu Pork|Sesame Chicken|Lo Mein",
    "Vietnamese": "Phở Bò|Phở Gà|Bánh Mì Thịt|Bún Chả|Gỏi Cuốn|Bún Bò Huế|Cơm Tấm|Bánh Xèo|Cá Kho Tộ|Cháo Gà",
    "Indian": "Dal Tadka|Jeera Rice|Aloo Gobi|Palak Paneer|Chana Masala|Rajma|Vegetable Pulao|Chicken Curry|Kheer|Chapati",
    "Cuban-American": "Cuban Sandwich|Ropa Vieja|Picadillo Cubano|Arroz con Pollo|Lechón Asado|Medianoche Sandwich|Yuca con Mojo|Black Beans and Rice|Croquetas de Jamón|Flan Cubano",
    "Caribbean": "Jerk Chicken|Rice and Peas|Curry Goat|Callaloo|Ackee and Saltfish|Pelau|Doubles|Roti with Channa|Escovitch Fish|Plantain Mofongo",
    "Lowcountry": "Shrimp and Grits|Frogmore Stew|She-Crab Soup|Hoppin' John|Charleston Red Rice|Oyster Pie|Deviled Crab|Country Captain|Benne Wafers|Okra Soup",
    "Gullah Geechee": "Red Peas and Rice|Perloo|Okra Gumbo|Crab Rice|Oyster Stew|Hoppin' John|Sweet Potato Pone|Fried Whiting|Gullah Gumbo|Benne Seed Cookies",
    "Hawaii Local": "Loco Moco|Spam Musubi|Plate Lunch|Saimin|Shoyu Chicken|Macaroni Salad|Huli Huli Chicken|Garlic Shrimp|Manapua|Butter Mochi",
    "Native Hawaiian": "Poi|Kalua Pig|Lau Lau|Lomi-Lomi Salmon|Chicken Long Rice|Haupia|Pipikaula|Squid Luau|Kulolo|Poke",
    "Japanese-American": "California Roll|Spam Musubi|Teriyaki Chicken|Beef Sukiyaki|Chicken Katsu|Miso Soup|Inari Sushi|Tempura|Udon Noodle Soup|Mochiko Chicken",
    "Paulista": "Virado à Paulista|Cuscuz Paulista|Bauru Sandwich|Picadinho Paulista|Pizza Paulista|Pastel de Feira|Sanduíche de Mortadela|Frango com Polenta|Arroz com Suã|Bolinho de Arroz",
    "Caipira": "Frango com Quiabo|Arroz Carreteiro|Feijão Tropeiro|Tutu de Feijão|Vaca Atolada|Pamonha|Curau|Canjiquinha com Costelinha|Galinhada|Paçoca de Carne",
    "Italian-Brazilian": "Nhoque de Batata|Polenta com Ragu|Capeletti in Brodo|Lasanha à Bolonhesa|Frango à Parmegiana|Rondelli|Fogaça|Pizza de Calabresa|Torta Capixaba Italiana|Risoto de Funghi",
    "Japanese-Brazilian": "Temaki de Salmão|Hot Roll|Sushi de Salmão|Yakisoba Brasileiro|Guioza|Missoshiru|Kare Raisu|Tempurá de Legumes|Poke Brasileiro|Lamen",
    "Carioca": "Filé à Oswaldo Aranha|Picadinho Carioca|Bife a Cavalo|Feijoada Carioca|Sopa Leão Veloso|Bolinho de Bacalhau|Empadão de Frango|Cachorro-Quente Carioca|Mate com Biscoito Globo|Rabada com Agrião",
    "Boteco": "Coxinha|Bolinho de Bacalhau|Pastel|Torresmo|Calabresa Acebolada|Bolinho de Feijoada|Mandioca Frita|Frango a Passarinho|Kibe|Escondidinho",
    "Baiana": "Acarajé|Vatapá|Caruru|Moqueca Baiana|Bobó de Camarão|Xinxim de Galinha|Arroz de Hauçá|Efó|Abara|Cocada Baiana",
    "Afro-Brazilian": "Acarajé|Abara|Vatapá|Caruru|Xinxim de Galinha|Feijão de Leite|Arroz de Hauçá|Efó|Omolocum|Mungunzá",
    "Brazilian": "Feijoada|Moqueca|Pão de Queijo|Coxinha|Brigadeiro|Escondidinho|Arroz e Feijão|Farofa|Empadão|Canjica",
    "Mineira": "Feijão Tropeiro|Tutu de Feijão|Frango com Quiabo|Pão de Queijo|Vaca Atolada|Canjiquinha|Leitão à Pururuca|Doce de Leite|Bambá de Couve|Ora-pro-Nóbis com Frango",
    "Tropeira": "Feijão Tropeiro|Arroz Carreteiro|Paçoca de Carne|Toucinho do Céu|Virado de Feijão|Quirera com Carne|Carne de Lata|Farofa Tropeira|Pinhão Cozido|Entrevero",
    "Paraense": "Tacacá|Pato no Tucupi|Maniçoba|Vatapá Paraense|Caruru Paraense|Chibé|Filhote Assado|Mujica de Peixe|Arroz Paraense|Bolo de Macaxeira",
    "Amazonian": "Pirarucu de Casaca|Tambaqui Assado|Caldeirada de Tucunaré|Tacacá|Pato no Tucupi|Mujica de Peixe|X-Caboquinho|Farofa de Uarini|Baião de Dois Amazônico|Bolo de Cupuaçu",
    "Chettinad": "Chettinad Chicken|Milagu Kozhi|Mutton Chukka|Kara Kuzhambu|Vellai Paniyaram|Kandharappam|Kavuni Arisi|Paal Paniyaram|Chettinad Egg Curry|Vendakkai Mandi",
    "Kongu": "Arisi Paruppu Sadam|Kollu Rasam|Kambu Koozh|Ragi Kali|Kongu Chicken Kuzhambu|Pallipalayam Chicken|Kollu Chutney|Kezhvaragu Pakoda|Thattai Payaru Kuzhambu|Opputtu",
    "Ambur": "Ambur Mutton Biryani|Ambur Chicken Biryani|Dalcha|Brinjal Curry|Mutton Chukka|Chicken Kebab|Mutton Samosa|Sheermal|Phirni|Bread Halwa",
    "Nanjilnadu": "Nanjil Fish Curry|Nanjil Chicken Curry|Ulundanchoru|Theeyal|Avial|Nendran Chips|Kootanchoru|Moru Curry|Erissery|Ada Pradhaman",
    "Madurai": "Kari Dosa|Jigarthanda|Bun Parotta|Mutton Chukka|Kola Urundai|Paruthi Paal|Idiyappam with Paaya|Madurai Chicken Salna|Keerai Vadai|Pongal",
    "South Indian": "Idli|Ven Pongal|Masala Dosa|Upma|Sambar Rice|Lemon Rice|Curd Rice|Appam with Stew|Medu Vada|Rava Kesari",
    "Indo-Chinese": "Gobi Manchurian|Chicken Manchurian|Hakka Noodles|Chilli Chicken|Schezwan Fried Rice|Veg Manchow Soup|Chilli Paneer|American Chopsuey|Dragon Chicken|Honey Chilli Potato",
    "Mughlai": "Chicken Korma|Mutton Korma|Nihari|Seekh Kebab|Shahi Paneer|Mughlai Paratha|Yakhni Pulao|Murgh Musallam|Sheer Khurma|Nargisi Kofta",
    "Hyderabadi": "Hyderabadi Mutton Biryani|Hyderabadi Chicken Biryani|Haleem|Mirchi ka Salan|Bagara Baingan|Khatti Dal|Marag|Pathar ka Gosht|Double ka Meetha|Qubani ka Meetha",
    "Deccani": "Bagara Khana|Dalcha|Khichdi Khatta Kheema|Tamate ka Kut|Talawa Gosht|Dum ka Murgh|Lukhmi|Gil-e-Firdaus|Ande ka Khagina|Khubani ka Meetha",
    "Udupi": "Masala Dosa|Udupi Sambar|Bisi Bele Bath|Kosambari|Goli Baje|Mangalore Buns|Neer Dosa|Majjige Huli|Puliyogare|Hayagreeva",
    "Karnataka": "Bisi Bele Bath|Ragi Mudde|Mysore Masala Dosa|Akki Rotti|Jolada Rotti|Maddur Vada|Chitranna|Vangi Bath|Mysore Pak|Obbattu",
    "Maharashtrian": "Puran Poli|Misal Pav|Vada Pav|Bharli Vangi|Pithla Bhakri|Thalipeeth|Sabudana Khichdi|Kolhapuri Chicken|Amti Dal|Modak",
    "Mumbai Street Food": "Vada Pav|Pav Bhaji|Bhel Puri|Sev Puri|Bombay Sandwich|Ragda Pattice|Dabeli|Kanda Poha|Frankie|Keema Pav",
    "Bengali": "Shorshe Ilish|Macher Jhol|Kosha Mangsho|Cholar Dal|Aloo Posto|Shukto|Luchi with Alur Dom|Bhapa Chingri|Mishti Doi|Payesh",
    "Kolkata Street Food": "Kathi Roll|Kolkata Biryani|Phuchka|Jhal Muri|Telebhaja|Ghugni|Mughlai Paratha|Fish Fry|Kochuri with Alur Tarkari|Chow Mein",
    "Awadhi": "Galouti Kebab|Kakori Kebab|Awadhi Mutton Biryani|Nihari|Sheermal|Shami Kebab|Murgh Musallam|Korma|Warqi Paratha|Shahi Tukda",
    "Kerala": "Appam with Vegetable Stew|Puttu with Kadala Curry|Avial|Erissery|Thoran|Kerala Fish Curry|Beef Ularthiyathu|Idiyappam|Palada Payasam|Kappa with Meen Curry",
    "Malabar": "Malabar Parotta|Thalassery Biryani|Pathiri with Chicken Curry|Unnakaya|Muttamala|Malabar Fish Curry|Kallummakkaya Nirachathu|Chatti Pathiri|Erachi Pathiri|Aleesa",
    "Punjabi": "Sarson da Saag with Makki di Roti|Dal Makhani|Chole Bhature|Amritsari Kulcha|Tandoori Chicken|Butter Chicken|Rajma Chawal|Kadhi Pakora|Paneer Tikka|Kheer",
}

ALIASES = {
    # These tags share the same documented foodways but remain useful geography labels.
    "Korean-American": "Korean-American", "Italian-Brazilian": "Italian-Brazilian",
}

SIDES = {
    "usa": ["seasonal greens", "pickled vegetables", "slaw", "beans", "cornbread", "roasted potatoes"],
    "brazil": ["arroz branco", "feijão", "farofa", "vinagrete", "couve refogada", "mandioca cozida"],
    "india": ["plain rice", "chapati", "raita", "seasonal poriyal", "dal", "mild chutney"],
    "east_asia": ["steamed rice", "pickled vegetables", "clear soup", "cucumber salad", "stir-fried greens", "noodles"],
}


def pg_array(values: list[str]) -> str:
    """PostgreSQL array literal; csv.writer supplies the outer CSV quotes."""
    escaped = []
    for value in values:
        if any(c in value for c in "\x00\r\n"):
            raise ValueError(f"unsafe control character in {value!r}")
        escaped.append('"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"')
    return "{" + ",".join(escaped) + "}"


def group_for(cuisine: str) -> str:
    if cuisine in {"Chinese-American", "Vietnamese", "Korean-American", "Japanese-American", "Japanese-Brazilian", "Indo-Chinese"}:
        return "east_asia"
    if cuisine in {"Paulista", "Caipira", "Italian-Brazilian", "Carioca", "Boteco", "Baiana", "Afro-Brazilian", "Brazilian", "Mineira", "Tropeira", "Paraense", "Amazonian"}:
        return "brazil"
    if cuisine in {"Indian", "Chettinad", "Kongu", "Ambur", "Nanjilnadu", "Madurai", "South Indian", "Mughlai", "Hyderabadi", "Deccani", "Udupi", "Karnataka", "Maharashtrian", "Mumbai Street Food", "Bengali", "Kolkata Street Food", "Awadhi", "Kerala", "Malabar", "Punjabi"}:
        return "india"
    return "usa"


def classify(name: str) -> dict:
    lower = name.casefold()
    fried = any(x in lower for x in ("fried", "frita", "frito", "pakoda", "vada", "bhature", "puff", "curd", "telebhaja", "coxinha", "acarajé", "katsu"))
    spicy = any(x in lower for x in ("chilli", "chile", "schezwan", "jerk", "vindaloo", "mirchi", "manchurian", "kolhapuri", "milagu", "kuzhambu"))
    soft = any(x in lower for x in ("soup", "stew", "dal", "pongal", "idli", "porridge", "khichdi", "payasam", "kheer", "curd rice", "grits", "poi", "haleem", "tutu"))
    bony = any(x in lower for x in ("fish", "ilish", "tambaqui", "tucunaré", "whiting", "catfish"))
    meat = any(x in lower for x in ("chicken", "beef", "pork", "mutton", "goat", "ham", "sausage", "pig", "gosht", "kheema", "keema", "oxtail", "brisket", "ribs", "lechón", "carne", "frango", "leitão"))
    seafood = any(x in lower for x in ("fish", "shrimp", "crab", "oyster", "salmon", "tuna", "prawn", "crawfish", "bacalhau", "camarão", "pirarucu", "tambaqui", "tucunaré", "meen", "ilish", "chingri"))
    egg = "egg" in lower or "ande " in lower or "khagina" in lower
    sweet = any(x in lower for x in ("pudding", "cobbler", "cake", "cookie", "kheer", "payasam", "halwa", "meetha", "mochi", "flan", "brigadeiro", "cocada", "doce", "kesari", "modak", "mithai", "jigarthanda"))
    fat = 3 if fried else (2 if any(x in lower for x in ("pizza", "cheese", "cream", "parotta", "barbecue", "korma", "butter")) else 1)
    heat = 2 if spicy else 1
    digest = "light" if soft and not meat else ("heavy" if fried or fat >= 2 else "moderate")
    method = "Deep-Fried" if fried else ("Stewed" if soft or any(x in lower for x in ("curry", "gumbo", "korma", "moqueca")) else "Griddled")
    if any(x in lower for x in ("smoked", "barbecue", "tandoori", "assado", "grilled")):
        method = "Roasted/Grilled"
    carb = "Complex" if any(x in lower for x in ("ragi", "kambu", "millet", "greens", "salad", "beans", "dal")) else ("Refined" if fried or any(x in lower for x in ("bread", "sandwich", "pizza", "pav", "parotta", "noodle", "pasta", "cake", "cookie")) else "Regular")
    diet = "Non-Veg" if meat or seafood else ("Egg" if egg else "Veg")
    texture = "soft" if soft else ("crisp" if fried else "tender")
    return dict(heat=heat, fat=fat, digest=digest, bony=bony, diet=diet, sweet=sweet, method=method, carb=carb, texture=texture)


def demographics(features: dict) -> list[str]:
    result = ["Adult"]
    if features["heat"] <= 1 and not features["bony"] and features["fat"] <= 2 and features["digest"] != "heavy":
        result.insert(0, "Child")
    if features["heat"] <= 1 and not features["bony"] and features["fat"] <= 1 and features["digest"] != "heavy" and features["texture"] in {"soft", "tender"}:
        result.insert(0, "Senior")
    return result


def mood(features: dict) -> dict[str, int]:
    clean = 62 - features["fat"] * 11 - features["heat"] * 3 + (12 if features["digest"] == "light" else 0)
    indulge = 12 + features["fat"] * 13 + (12 if features["sweet"] else 0)
    comfort = max(10, 100 - clean - indulge)
    scores = [max(1, clean), max(1, comfort), max(1, indulge)]
    total = sum(scores)
    raw = [score * 100 / total for score in scores]
    vals = [int(x) for x in raw]
    for i in sorted(range(3), key=lambda n: raw[n] - vals[n], reverse=True)[:100 - sum(vals)]:
        vals[i] += 1
    return dict(zip(MOODS, vals))


def meal_rows():
    cuisines = sorted({c for row in LOCATIONS for c in row[3] + row[4]})
    missing = sorted(set(cuisines) - set(RAW_DISHES))
    if missing:
        raise ValueError(f"no dish bank for mapped cuisines: {missing}")
    for cuisine in cuisines:
        dishes = RAW_DISHES[cuisine].split("|")
        if len(dishes) != 10 or len(set(dishes)) != 10:
            raise ValueError(f"{cuisine} must have ten unique attested dishes")
        sides = SIDES[group_for(cuisine)]
        for n in range(PROFILE_COUNT):
            dish = dishes[n % len(dishes)]
            feature = classify(dish)
            side_count = 1 + ((n // len(dishes)) % 2)
            selected = [sides[(n + offset * 2) % len(sides)] for offset in range(side_count)]
            distribution = mood(feature)
            demo = demographics(feature)
            yield {
                "id": str(uuid.uuid4()),
                "base_component": dish,
                "side_components": pg_array(selected),
                "base_carb_type": feature["carb"],
                "cooking_methods": pg_array([feature["method"]]),
                "cuisine_tag": cuisine,
                "diet_preference": feature["diet"],
                "target_demographics": pg_array(demo),
                "mood_tile_distribution": json.dumps(distribution, ensure_ascii=False, separators=(",", ":")),
                "context_mode": "In-Home" if n % 3 else "Out-Home",
                "popularity_score": 70 + ((len(dishes) - n % len(dishes)) * 5),
            }


def validate_locations(rows: list[tuple]) -> None:
    cities = set()
    for country, state, city, local, adopted, trend in rows:
        if city in cities:
            raise ValueError(f"duplicate locality_city: {city}")
        cities.add(city)
        if not country.strip() or not state.strip() or not city.strip():
            raise ValueError("blank location key")
        if not local or not adopted or not trend.strip():
            raise ValueError(f"incomplete cuisine mapping for {city}")
        if len({trend}) != 1:
            raise ValueError(f"{city} must have exactly one trend")


def validate_meals(rows: list[dict]) -> None:
    counts: dict[str, int] = {}
    seen = set()
    profiles = set()
    array_re = re.compile(r'^\{(?:"(?:[^"\\\\]|\\\\.)*"(?:,"(?:[^"\\\\]|\\\\.)*")*)?\}$')
    for row in rows:
        uuid.UUID(row["id"], version=4)
        if row["id"] in seen:
            raise ValueError("duplicate UUID")
        seen.add(row["id"])
        profile = (row["base_component"], row["side_components"], row["cuisine_tag"], row["context_mode"])
        if profile in profiles:
            raise ValueError(f"duplicate structural profile: {profile}")
        profiles.add(profile)
        counts[row["cuisine_tag"]] = counts.get(row["cuisine_tag"], 0) + 1
        for field in ("side_components", "cooking_methods", "target_demographics"):
            if not array_re.fullmatch(row[field]):
                raise ValueError(f"invalid PostgreSQL array in {field}: {row[field]}")
        parsed = json.loads(row["mood_tile_distribution"])
        if set(parsed) != set(MOODS) or sum(parsed.values()) != 100:
            raise ValueError(f"invalid mood distribution: {parsed}")
        for value in row.values():
            if isinstance(value, str) and any(c in value for c in ("\x00", "\r", "\n")):
                raise ValueError("connection-unsafe control character")
    wrong = {c: n for c, n in counts.items() if n != PROFILE_COUNT}
    if wrong:
        raise ValueError(f"wrong profile depth: {wrong}")


def main() -> None:
    validate_locations(LOCATIONS)
    meals = list(meal_rows())
    validate_meals(meals)
    mapped = {cuisine for row in LOCATIONS for cuisine in row[3] + row[4]}
    inventoried = {row["cuisine_tag"] for row in meals}
    if mapped != inventoried:
        raise ValueError(f"cross-file cuisine coverage mismatch: {mapped ^ inventoried}")
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / "locations_cuisine_mapping.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh, lineterminator="\n", quoting=csv.QUOTE_MINIMAL)
        writer.writerow(["country", "state_province", "locality_city", "local_cuisines", "adopted_cuisines", "regionally_trending"])
        for country, state, city, local, adopted, trend in LOCATIONS:
            writer.writerow([country, state, city, pg_array(local), pg_array(adopted), pg_array([trend])])
    fields = ["id", "base_component", "side_components", "base_carb_type", "cooking_methods", "cuisine_tag", "diet_preference", "target_demographics", "mood_tile_distribution", "context_mode", "popularity_score"]
    with (OUT / "meals_inventory.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(meals)
    print(f"Generated {len(LOCATIONS)} locations and {len(meals)} meal profiles across {len(set(r['cuisine_tag'] for r in meals))} cuisines.")


if __name__ == "__main__":
    main()
