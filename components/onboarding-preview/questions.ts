export type Locale = "es" | "en";
export const questions: Record<number,{title:[string,string];options:Array<[string,string,string]>}> = {
  "1": {
    "title": [
      "¿Cuál es tu situación laboral?",
      "What’s your employment situation?"
    ],
    "options": [
      [
        "employed",
        "Tengo empleo",
        "I’m employed"
      ],
      [
        "unemployed",
        "Estoy desempleado",
        "I’m unemployed"
      ],
      [
        "self",
        "Trabajo por cuenta propia",
        "I’m self-employed"
      ],
      [
        "student",
        "Soy estudiante",
        "I’m a student"
      ],
      [
        "first",
        "Busco mi primer empleo",
        "I’m looking for my first job"
      ]
    ]
  },
  "2": {
    "title": [
      "¿Cómo estás llevando tu búsqueda de empleo?",
      "How are you approaching your job search?"
    ],
    "options": [
      [
        "active",
        "Estoy buscando activamente",
        "I’m actively looking"
      ],
      [
        "open",
        "Considero nuevas oportunidades",
        "I’m open to opportunities"
      ],
      [
        "exploring",
        "Solo estoy explorando",
        "I’m just exploring"
      ]
    ]
  },
  "3": {
    "title": [
      "¿Cuánto tiempo llevas buscando empleo?",
      "How long have you been looking?"
    ],
    "options": [
      [
        "one",
        "1–3 meses",
        "1–3 months"
      ],
      [
        "three",
        "3–6 meses",
        "3–6 months"
      ],
      [
        "six",
        "Más de 6 meses",
        "More than 6 months"
      ],
      [
        "none",
        "Ahora mismo no busco activamente",
        "I’m not actively looking right now"
      ]
    ]
  },
  "6": {
    "title": [
      "¿Tienes tu CV a mano?",
      "Do you have your résumé handy?"
    ],
    "options": [
      [
        "yes",
        "Tengo mi CV",
        "I have my résumé"
      ],
      [
        "no",
        "No tengo mi CV",
        "I don’t have my résumé"
      ]
    ]
  },
  "9": {
    "title": [
      "¿Qué te ayudaría más ahora mismo?",
      "What would help you most right now?"
    ],
    "options": [
      [
        "match",
        "Encontrar empleos que valgan mi tiempo",
        "Find jobs worth my time"
      ],
      [
        "tailor",
        "Personalizar cada candidatura",
        "Tailor each application"
      ],
      [
        "salary",
        "Comparar salarios para ganar más",
        "Compare salaries to earn more"
      ],
      [
        "apply",
        "Que alguien se postule por mí",
        "Have someone apply for me"
      ]
    ]
  },
  "12": {
    "title": [
      "¿Qué nivel te parece más adecuado?",
      "Which level fits you best?"
    ],
    "options": [
      [
        "intern",
        "Practicante",
        "Intern"
      ],
      [
        "junior",
        "Junior",
        "Junior"
      ],
      [
        "mid",
        "Nivel intermedio",
        "Mid-level"
      ],
      [
        "senior",
        "Senior",
        "Senior"
      ],
      [
        "lead",
        "Líder de equipo",
        "Team lead"
      ],
      [
        "director",
        "Director",
        "Director"
      ],
      [
        "executive",
        "Ejecutivo",
        "Executive"
      ]
    ]
  },
  "15": {
    "title": [
      "¿Qué tipo de trabajo te interesa?",
      "What type of work interests you?"
    ],
    "options": [
      [
        "full",
        "Tiempo completo",
        "Full-time"
      ],
      [
        "part",
        "Tiempo parcial",
        "Part-time"
      ],
      [
        "intern",
        "Prácticas",
        "Internship"
      ],
      [
        "contract",
        "Por contrato",
        "Contract"
      ]
    ]
  },
  "16": {
    "title": [
      "¿Cómo te gustaría trabajar?",
      "How would you like to work?"
    ],
    "options": [
      [
        "remote",
        "Remoto",
        "Remote"
      ],
      [
        "hybrid",
        "Híbrido",
        "Hybrid"
      ],
      [
        "onsite",
        "Presencial",
        "On-site"
      ]
    ]
  },
  "17": {
    "title": [
      "¿Te mudarías por un trabajo?",
      "Would you relocate for a job?"
    ],
    "options": [
      [
        "yes",
        "Sí",
        "Yes"
      ],
      [
        "no",
        "No",
        "No"
      ],
      [
        "maybe",
        "Quizás, si las condiciones son buenas",
        "Maybe, for the right offer"
      ]
    ]
  },
  "19": {
    "title": [
      "¿Cuál es tu situación de autorización de trabajo?",
      "What’s your work authorization status?"
    ],
    "options": [
      [
        "eu",
        "Ciudadanía de la UE o del EEE",
        "EU or EEA citizenship"
      ],
      [
        "resident",
        "Permiso de residencia permanente",
        "Permanent residence permit"
      ],
      [
        "blue",
        "Tarjeta Azul de la UE",
        "EU Blue Card"
      ],
      [
        "permit",
        "Visado o permiso nacional de trabajo",
        "National work visa or permit"
      ],
      [
        "authorized",
        "Tengo autorización, no necesito patrocinio",
        "Authorized, no sponsorship needed"
      ],
      [
        "not-yet",
        "Aún no tengo autorización",
        "Not yet authorized"
      ],
      [
        "other",
        "Otra situación o especificar por país",
        "Other or specify by country"
      ]
    ]
  },
  "22": {
    "title": [
      "¿Cómo quieres que se envíen las candidaturas?",
      "How would you like applications to be sent?"
    ],
    "options": [
      [
        "manual",
        "Revisaré cada candidatura",
        "I’ll review each application"
      ],
      [
        "approve",
        "Prepara las mejores coincidencias y yo apruebo",
        "Prepare the best matches for my approval"
      ],
      [
        "rules",
        "Postúlate por mí dentro de mis reglas",
        "Apply for me within my rules"
      ]
    ]
  }
};
export const countries = [
  ["ES","España","Spain"],["MX","México","Mexico"],["AR","Argentina","Argentina"],["CO","Colombia","Colombia"],
  ["CL","Chile","Chile"],["PE","Perú","Peru"],["US","Estados Unidos","United States"],["CA","Canadá","Canada"],
  ["GB","Reino Unido","United Kingdom"],["DE","Alemania","Germany"],["PT","Portugal","Portugal"],["WORLD","En todo el mundo","Worldwide"],
] as const;
export function label(step:number,value:string,locale:Locale){
  return questions[step]?.options.find(option=>option[0]===value)?.[locale==="es"?1:2] ?? "";
}
