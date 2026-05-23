"""
Agency Nexus — Data Generator
==============================
Generates a rich mock dataset for 7 agency clients combining:
  - Internal profitability metrics (Profit Protector engine)
  - External market opportunity signals (Market Sentinel engine)

Output: nexus_data.json
"""

import pandas as pd
import json
import random
from datetime import datetime

random.seed(42)

# ─── Constants ────────────────────────────────────────────────────────────────
BLENDED_HOURLY_COST = 45  # USD — agency's all-in cost per billable hour

# ─── Client Definitions ───────────────────────────────────────────────────────
# Each client: name, industry, retainer, AM hours, design hours, ads hours
# Intentionally designed so some clients are "toxic" (cost > retainer)
CLIENTS_RAW = [
    {
        "client_name":      "Apex Dynamics",
        "industry":         "E-Commerce / Electronics",
        "monthly_retainer": 8500,
        "am_hours":         22,
        "design_hours":     35,
        "ads_hours":        18,
        "competitor":       "NovaTech Gadgets",
        "competitor_status":"Out of Stock",   # ← triggers Green Alert
        "competitor_price_drop": False,
        "recommended_action": "Increase ad spend on search & display — competitor stockout detected.",
    },
    {
        "client_name":      "Bloom & Co.",
        "industry":         "Health & Beauty",
        "monthly_retainer": 5200,
        "am_hours":         40,   # heavy AM over-servicing
        "design_hours":     60,   # heavy design over-servicing
        "ads_hours":        20,
        "competitor":       "GlowNatural",
        "competitor_status":"In Stock",
        "competitor_price_drop": False,
        "recommended_action": None,
    },
    {
        "client_name":      "Ironclad Logistics",
        "industry":         "B2B Freight & Supply Chain",
        "monthly_retainer": 12000,
        "am_hours":         28,
        "design_hours":     30,
        "ads_hours":        22,
        "competitor":       "SwiftFreight",
        "competitor_status":"In Stock",
        "competitor_price_drop": True,   # ← price drop alert
        "recommended_action": "Competitor dropped pricing 18%. Launch value-positioning campaign immediately.",
    },
    {
        "client_name":      "Solaris Realty",
        "industry":         "Real Estate",
        "monthly_retainer": 7800,
        "am_hours":         55,   # wildly over-serviced
        "design_hours":     70,
        "ads_hours":        25,
        "competitor":       "PrimeNest Properties",
        "competitor_status":"Out of Stock",   # ← triggers Green Alert
        "competitor_price_drop": False,
        "recommended_action": "Competitor pulled inventory off market. Push listing ads aggressively now.",
    },
    {
        "client_name":      "CeruleanTech SaaS",
        "industry":         "B2B SaaS",
        "monthly_retainer": 15500,
        "am_hours":         20,
        "design_hours":     25,
        "ads_hours":        30,
        "competitor":       "NexLayer Cloud",
        "competitor_status":"In Stock",
        "competitor_price_drop": False,
        "recommended_action": None,
    },
    {
        "client_name":      "Verde Organics",
        "industry":         "Food & Beverage",
        "monthly_retainer": 4800,
        "am_hours":         18,
        "design_hours":     22,
        "ads_hours":        12,
        "competitor":       "PureHarvest Foods",
        "competitor_status":"Out of Stock",   # ← triggers Green Alert
        "competitor_price_drop": False,
        "recommended_action": "Key competitor SKUs sold out across 3 major platforms. Boost social & search spend.",
    },
    {
        "client_name":      "Momentum Fitness",
        "industry":         "Health & Fitness",
        "monthly_retainer": 6200,
        "am_hours":         48,   # over-serviced
        "design_hours":     52,
        "ads_hours":        18,
        "competitor":       "IronPulse Gear",
        "competitor_status":"In Stock",
        "competitor_price_drop": True,   # ← price drop alert
        "recommended_action": "Competitor reduced subscription price by 22%. Immediate retention campaign needed.",
    },
]

# ─── Build DataFrame ──────────────────────────────────────────────────────────
df = pd.DataFrame(CLIENTS_RAW)

# Hour & Cost calculations
df["total_hours_spent"] = df["am_hours"] + df["design_hours"] + df["ads_hours"]
df["agency_cost"]       = df["total_hours_spent"] * BLENDED_HOURLY_COST
df["agency_net_profit"] = df["monthly_retainer"] - df["agency_cost"]
df["profit_margin_pct"] = (df["agency_net_profit"] / df["monthly_retainer"] * 100).round(1)

# Client health status
def classify_client(row):
    if row["agency_net_profit"] < 0:
        return "Toxic / Bleeding"
    elif row["profit_margin_pct"] < 20:
        return "At Risk"
    else:
        return "Healthy"

df["client_status"] = df.apply(classify_client, axis=1)

# Market opportunity flag (boolean for filtering)
df["market_opportunity"] = (
    (df["competitor_status"] == "Out of Stock") |
    (df["competitor_price_drop"] == True)
)

# Opportunity type label
def opportunity_label(row):
    if row["competitor_status"] == "Out of Stock":
        return "Competitor Stockout"
    elif row["competitor_price_drop"]:
        return "Competitor Price Drop"
    return None

df["opportunity_type"] = df.apply(opportunity_label, axis=1)

# ─── Rename columns to camelCase for JS-friendly JSON ─────────────────────────
df_out = df.rename(columns={
    "client_name":        "clientName",
    "industry":           "industry",
    "monthly_retainer":   "monthlyRetainer",
    "am_hours":           "amHours",
    "design_hours":       "designHours",
    "ads_hours":          "adsHours",
    "total_hours_spent":  "totalHoursSpent",
    "agency_cost":        "agencyCost",
    "agency_net_profit":  "agencyNetProfit",
    "profit_margin_pct":  "profitMarginPct",
    "client_status":      "clientStatus",
    "competitor":         "competitor",
    "competitor_status":  "competitorStatus",
    "competitor_price_drop": "competitorPriceDrop",
    "recommended_action": "recommendedAction",
    "market_opportunity": "marketOpportunity",
    "opportunity_type":   "opportunityType",
})

# ─── Summary KPIs (appended to JSON for JS to consume directly) ───────────────
total_revenue     = int(df["monthly_retainer"].sum())
total_cost        = int(df["agency_cost"].sum())
total_profit      = int(df["agency_net_profit"].sum())
toxic_count       = int((df["client_status"] == "Toxic / Bleeding").sum())
at_risk_count     = int((df["client_status"] == "At Risk").sum())
opportunity_count = int(df["market_opportunity"].sum())
avg_margin        = round(df["profit_margin_pct"].mean(), 1)

summary = {
    "generatedAt":        datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    "blendedHourlyCost":  BLENDED_HOURLY_COST,
    "totalRevenue":       total_revenue,
    "totalAgencyCost":    total_cost,
    "totalNetProfit":     total_profit,
    "overallMarginPct":   round(total_profit / total_revenue * 100, 1),
    "avgClientMarginPct": avg_margin,
    "toxicClientCount":   toxic_count,
    "atRiskClientCount":  at_risk_count,
    "activeOpportunities":opportunity_count,
}

# ─── Assemble & Export ────────────────────────────────────────────────────────
payload = {
    "summary": summary,
    "clients": df_out.to_dict(orient="records"),
}

output_path = "nexus_data.json"

# Replace NaN / float('nan') with None so JSON encodes as null
import math

def sanitize(obj):
    """Recursively replace NaN values with None for clean JSON output."""
    if isinstance(obj, dict):
        return {k: sanitize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize(v) for v in obj]
    if isinstance(obj, float) and math.isnan(obj):
        return None
    return obj

with open(output_path, "w", encoding="utf-8") as f:
    json.dump(sanitize(payload), f, indent=2)

print("=" * 56)
print("  Agency Nexus — Data Generation Complete")
print("=" * 56)
print(f"  Output       : {output_path}")
print(f"  Clients      : {len(df)} total")
print(f"  Total Revenue: ${total_revenue:,}")
print(f"  Total Profit : ${total_profit:,}  ({round(total_profit/total_revenue*100,1)}%)")
print(f"  Toxic Clients: {toxic_count}")
print(f"  Opportunities: {opportunity_count} active signals")
print("=" * 56)

# ─── Console preview table ────────────────────────────────────────────────────
preview = df[["client_name","monthly_retainer","agency_cost",
              "agency_net_profit","profit_margin_pct","client_status"]].copy()
preview.columns = ["Client","Retainer $","Cost $","Net Profit $","Margin %","Status"]
print("\nClient Profitability Breakdown:")
print(preview.to_string(index=False))
