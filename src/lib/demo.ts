import type { Graph, Link } from "./graph";
export const demo: Graph = {
  viewer: "maya",
  people: [
    ["maya", "Maya Chen"],
    ["jules", "Jules Rivera"],
    ["alex", "Alex Morgan"],
    ["imani", "Imani Reed"],
    ["theo", "Theo Park"],
    ["sam", "Sam Ortiz"],
    ["robin", "Robin Lee"],
  ].map(([id, name]) => ({ id, name, handle: id })),
  links: [
    ["maya", "jules", "bandmates"],
    ["maya", "alex", "former coworkers"],
    ["maya", "imani", "neighbors"],
    ["maya", "theo", "book club"],
    ["jules", "imani", "choir friends"],
    ["jules", "sam", "studio mates"],
    ["alex", "sam", "cycling club"],
  ].map(([a, b, label]) => ({ a, b, labels: [label] })),
};

const firstNames = [
  "Avery",
  "Eli",
  "Sofia",
  "Jamie",
  "Noor",
  "Mateo",
  "Mei",
  "Riley",
  "Leila",
  "Jordan",
  "Priya",
  "Owen",
  "Carmen",
  "Nico",
  "Amara",
  "Kai",
  "Anika",
  "Taylor",
  "Jin",
  "Zoe",
];
const lastNames = [
  "Alvarez",
  "Bennett",
  "Choudhury",
  "Das",
  "Ellis",
  "Flores",
  "Gupta",
  "Hart",
  "Ibrahim",
  "Jones",
  "Kim",
  "Lawson",
  "Mendoza",
  "Nakamura",
  "Okafor",
  "Patel",
  "Quinn",
  "Ross",
  "Singh",
  "Wu",
];

const groupActivities = [
  "community garden",
  "choir",
  "film club",
  "soccer league",
  "tool library",
  "volunteer crew",
  "hiking group",
  "ceramics studio",
  "language exchange",
  "food co-op",
  "theater group",
  "community radio",
];

function demoLink(a: string, b: string, label: string, typeId?: string): Link {
  return {
    a,
    b,
    labels: [label],
    ...(typeId ? { labelTypes: [{ label, typeId }] } : {}),
  };
}

function makeLargeDemo(): Graph {
  const groups = groupActivities.map((_, group) =>
    firstNames.map((first, index) => {
      const last = lastNames[(group + index * 7) % lastNames.length];
      const id = `demo-${group + 1}-${index + 1}`;
      const handle =
        index % 4 === 3
          ? undefined
          : `${first.toLowerCase()}.${last.toLowerCase()}`;
      // Two independently searchable accountless people have the same name.
      const name = group < 2 && index === 3 ? "Jamie Bell" : `${first} ${last}`;
      return { id, name, ...(handle ? { handle } : {}) };
    }),
  );

  const [bandmates, coworkers, neighbors, bookClub, choir, studio, cycling] =
    demo.links;
  const links: Link[] = [
    demoLink(bandmates.a, bandmates.b, bandmates.labels[0], "friendship"),
    demoLink(coworkers.a, coworkers.b, coworkers.labels[0], "work"),
    neighbors,
    {
      ...bookClub,
      labels: [...bookClub.labels, "cousins"],
      labelTypes: [
        { label: bookClub.labels[0], typeId: "friendship" },
        { label: "cousins", typeId: "family" },
      ],
    },
    demoLink(choir.a, choir.b, choir.labels[0], "friendship"),
    demoLink(studio.a, studio.b, studio.labels[0], "work"),
    demoLink(cycling.a, cycling.b, cycling.labels[0], "friendship"),
  ];

  for (const [group, people] of groups.entries()) {
    for (const [index, person] of people.entries()) {
      const next = people[(index + 1) % people.length];
      links.push(
        demoLink(person.id, next.id, groupActivities[group], "friendship"),
      );
      if (index % 4 === 0) {
        links.push(
          demoLink(
            person.id,
            people[(index + 5) % people.length].id,
            "project partners",
            "work",
          ),
        );
      } else if (index % 4 === 2) {
        links.push(
          demoLink(
            person.id,
            people[(index + 5) % people.length].id,
            "cousins",
            "family",
          ),
        );
      }
    }
    const nextGroup = groups[(group + 1) % groups.length];
    links.push(demoLink(people[10].id, nextGroup[0].id, "volunteers"));
  }

  links.push(
    demoLink("jules", groups[0][0].id, "community garden", "friendship"),
    demoLink("alex", groups[3][0].id, "teammates", "work"),
    demoLink("imani", groups[6][0].id, "cousins", "family"),
    demoLink("theo", groups[9][0].id, "neighbors"),
  );
  return {
    viewer: demo.viewer,
    people: [...demo.people, ...groups.flat()],
    links,
  };
}

export const largeDemo = makeLargeDemo();
