export type Topic = {
  slug: string;
  title: string;
  symbol: string;
  blurb: string;
  formula: string;
  level: string;
  lessons: { title: string; body: string; formula?: string; example?: { problem: string; steps: string[] } }[];
};

export const TOPICS: Topic[] = [
  {
    slug: "algebra",
    title: "Algebra",
    symbol: "x",
    level: "Foundations",
    blurb: "Unknowns, equations and the art of balancing both sides.",
    formula: String.raw`ax + b = c \;\Rightarrow\; x = \frac{c-b}{a}`,
    lessons: [
      {
        title: "Solving linear equations",
        body: "An equation is a balance. Whatever you do to one side, you must do to the other. Undo addition with subtraction and multiplication with division until the unknown stands alone.",
        formula: String.raw`3x + 4 = 19`,
        example: { problem: String.raw`3x + 4 = 19`, steps: [String.raw`3x = 19 - 4 = 15`, String.raw`x = \tfrac{15}{3} = 5`] },
      },
      {
        title: "The quadratic formula",
        body: "Every quadratic equation can be solved with one formula. The discriminant b² − 4ac tells you how many real solutions there are before you compute them.",
        formula: String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
        example: { problem: String.raw`x^2 - 5x + 6 = 0`, steps: [String.raw`\Delta = 25 - 24 = 1`, String.raw`x = \tfrac{5 \pm 1}{2}`, String.raw`x = 3 \text{ or } x = 2`] },
      },
      {
        title: "Expanding brackets",
        body: "Multiply every term in the first bracket by every term in the second. Special products like the square of a sum appear so often that they are worth memorising.",
        formula: String.raw`(a+b)^2 = a^2 + 2ab + b^2`,
      },
    ],
  },
  {
    slug: "geometry",
    title: "Geometry",
    symbol: "△",
    level: "Shapes & space",
    blurb: "Angles, triangles, circles and the relationships that bind them.",
    formula: String.raw`a^2 + b^2 = c^2`,
    lessons: [
      {
        title: "Pythagoras' theorem",
        body: "In a right triangle, the square on the hypotenuse equals the sum of the squares on the other two sides. It turns geometry into arithmetic.",
        formula: String.raw`c = \sqrt{a^2 + b^2}`,
        example: { problem: String.raw`a = 6,\; b = 8`, steps: [String.raw`c^2 = 36 + 64 = 100`, String.raw`c = 10`] },
      },
      {
        title: "Angles in a triangle",
        body: "The interior angles of any triangle add up to 180°. Knowing two angles always gives you the third.",
        formula: String.raw`\alpha + \beta + \gamma = 180^\circ`,
      },
      {
        title: "Circles",
        body: "π is the ratio of a circle's circumference to its diameter — the same for every circle in the universe.",
        formula: String.raw`C = 2\pi r, \qquad A = \pi r^2`,
      },
    ],
  },
  {
    slug: "fractions",
    title: "Fractions",
    symbol: "½",
    level: "Foundations",
    blurb: "Parts of a whole — adding, simplifying and comparing with confidence.",
    formula: String.raw`\frac{a}{b} + \frac{c}{d} = \frac{ad + bc}{bd}`,
    lessons: [
      {
        title: "Simplifying",
        body: "Divide the numerator and denominator by their greatest common divisor. The value of the fraction does not change — only its appearance.",
        formula: String.raw`\frac{18}{24} = \frac{18 \div 6}{24 \div 6} = \frac{3}{4}`,
      },
      {
        title: "Adding fractions",
        body: "You can only add pieces of the same size. Rewrite both fractions with a common denominator, then add the numerators.",
        formula: String.raw`\frac{1}{3} + \frac{1}{4} = \frac{4}{12} + \frac{3}{12} = \frac{7}{12}`,
      },
      {
        title: "Dividing fractions",
        body: "Dividing by a fraction is the same as multiplying by its reciprocal.",
        formula: String.raw`\frac{a}{b} \div \frac{c}{d} = \frac{a}{b} \cdot \frac{d}{c}`,
      },
    ],
  },
  {
    slug: "number-theory",
    title: "Number theory",
    symbol: "ℕ",
    level: "Explorations",
    blurb: "Primes, divisibility and the hidden patterns of whole numbers.",
    formula: String.raw`n = p_1^{a_1} p_2^{a_2} \cdots p_k^{a_k}`,
    lessons: [
      {
        title: "Prime numbers",
        body: "A prime has exactly two divisors: 1 and itself. Every whole number greater than 1 factors into primes in exactly one way.",
        formula: String.raw`360 = 2^3 \cdot 3^2 \cdot 5`,
      },
      {
        title: "Greatest common divisor",
        body: "Euclid's algorithm finds the GCD by repeatedly replacing the larger number with the remainder — one of the oldest algorithms still in use.",
        formula: String.raw`\gcd(a, b) = \gcd(b,\, a \bmod b)`,
      },
    ],
  },
  {
    slug: "calculus",
    title: "Calculus",
    symbol: "∫",
    level: "Advanced",
    blurb: "Rates of change and accumulation — the mathematics of motion.",
    formula: String.raw`\frac{d}{dx}x^n = n x^{n-1}`,
    lessons: [
      {
        title: "The derivative",
        body: "The derivative measures how fast a quantity changes — the slope of the tangent line at a point.",
        formula: String.raw`f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}`,
      },
      {
        title: "The fundamental theorem",
        body: "Integration and differentiation are inverse operations. To find the area under a curve, find an antiderivative.",
        formula: String.raw`\int_a^b f(x)\,dx = F(b) - F(a)`,
      },
    ],
  },
  {
    slug: "statistics",
    title: "Statistics",
    symbol: "σ",
    level: "Data",
    blurb: "Averages, spread and how to reason honestly with data.",
    formula: String.raw`\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i`,
    lessons: [
      {
        title: "Mean, median and mode",
        body: "Three ways to describe the centre of a data set. The median resists outliers; the mean uses every value.",
        formula: String.raw`\bar{x} = \frac{x_1 + x_2 + \cdots + x_n}{n}`,
      },
      {
        title: "Standard deviation",
        body: "How far, on average, values sit from the mean. Small σ means tightly clustered data.",
        formula: String.raw`\sigma = \sqrt{\frac{1}{n}\sum_{i=1}^{n}(x_i - \bar{x})^2}`,
      },
    ],
  },
];

export const getTopic = (slug: string) => TOPICS.find((t) => t.slug === slug);
