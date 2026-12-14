// Stat names shared by the JScratch preview and its editor stat sheet. Percent
// entries are stored as percentage points in the combat engine.
export const PARTY_STAT_GROUPS = [
    {title:"Main stats", rows:[
        {key:"health",label:"Max HP",resource:"HP"},
        {key:"attack",label:"Attack"},
        {key:"defense",label:"Defense"},
        {key:"mana",label:"Max MP",resource:"MP"},
        {key:"stamina",label:"Max Stamina",resource:"Stamina"},
        {key:"energy",label:"Max Energy",resource:"Energy"},
        {key:"speed",label:"Movement speed"},
        {key:"crit_rate",label:"Crit rate",percent:true},
        {key:"crit_dmg",label:"Crit damage",percent:true}
    ]},
    {title:"Combat modifiers", rows:[
        {key:"attack_speed",label:"Attack speed bonus",percent:true},
        {key:"attack_size_bonus",label:"Attack size bonus",percent:true},
        {key:"damage_increase",label:"Damage increase",percent:true},
        {key:"damage_reduction",label:"Damage reduction",percent:true},
        {key:"unempowered_reduction",label:"Super Shield reduction",percent:true},
        {key:"break_damage_taken",label:"Shield-break damage taken bonus",percent:true},
        {key:"piercing",label:"Piercing"},
        {key:"dodge",label:"Dodge chance",percent:true},
        {key:"debuff_resistance",label:"Debuff resistance",percent:true},
        {key:"incoming_crit_reduction",label:"Incoming crit chance reduction",percent:true},
        {key:"incoming_piercing_reduction",label:"Incoming piercing reduction",percent:true},
        {key:"incoming_piercing_flat_reduction",label:"Incoming piercing reduction (flat)"},
        {key:"backside_damage_taken",label:"Backside damage taken bonus",percent:true},
        {key:"periodic_damage_taken",label:"Damage-over-time taken bonus",percent:true}
    ]},
    {title:"Recovery and utility", rows:[
        {key:"mana_regen",label:"Mana regeneration"},
        {key:"stamina_regen",label:"Stamina regeneration"},
        {key:"healing_rate",label:"Healing effectiveness",percent:true},
        {key:"gauge_gain",label:"Energy gauge gain bonus",percent:true},
        {key:"cooldown_red",label:"Cooldown reduction",percent:true},
        {key:"aura_duration",label:"Elemental aura duration bonus",percent:true},
        {key:"luck",label:"Luck"}
    ]}
];

export const PARTY_ELEMENTS = [
    {id:"light",label:"Light",color:"#f5dc91"},
    {id:"shadow",label:"Shadow",color:"#a391dc"},
    {id:"fire",label:"Fire",color:"#ff855d"},
    {id:"water",label:"Water",color:"#57bdf7"},
    {id:"wind",label:"Wind",color:"#5edbbd"},
    {id:"earth",label:"Earth",color:"#e9c370"}
];

export const PARTY_STAT_KEYS = [
    ...PARTY_STAT_GROUPS.flatMap(group=>group.rows.map(row=>row.key)),
    ...PARTY_ELEMENTS.flatMap(({id})=>[id+"_resistance",id+"_damage"])
];
