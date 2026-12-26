export const examples = {
  'Launch post': {
    title: 'Meet Daylight',
    text: `In today’s fast-paced world, staying on top of your schedule can feel like a full-time job.

That’s why we’re thrilled to announce Daylight, a game changer for busy teams. It’s not just a calendar. It’s a whole new way to take back your time.

Last Tuesday, our designer had six meetings before lunch. Daylight moved four of them into a single afternoon and left her a three-hour stretch to finish the new booking screen.

The best part? You can get started for free.`,
  },
  'Work email': {
    title: 'A quick follow-up',
    text: `Hi Maya,

I hope this email finds you well. I wanted to take a moment to thank you for walking us through the repairs on Friday.

Could you send me the estimate for the kitchen window separately? I can cover the glass this month. The frame will have to wait until June.

Please don’t hesitate to reach out if you have any questions.

Thanks,
Sam`,
  },
  'Personal essay': {
    title: 'Spare key',
    text: `I found a spare key in the pocket of Dad’s old coat. The tag still had our address on it, in his handwriting.

I wanted to take a moment to tell you how much that meant to me.

Actually, I just stood there with my hand in my pocket for a while.`,
  },
  'Product update': {
    title: 'What changed on Tuesday',
    text: `We moved the save button back to the top of the page.

In March we put it under the three dots to make room for the new filter. Within a week, twelve people had written to ask where it went. Two of them had already redone a whole afternoon of work.

Your filters still fit. We shortened the label on the date picker.`,
  },
  'Phrase contrast': {
    title: 'A change of meaning',
    text: 'Let that sink in.\n\nLet that sink into the sand.',
  },
  'Linear algebra notes': {
    title: 'Linear algebra notes',
    text: `A matrix $A \\in \\mathbb{R}^{n \\times n}$ is invertible exactly when $\\det A \\neq 0$. The determinant is the signed volume scaling of the linear map, so its sign tells us whether orientation is preserved.

For a diagonal matrix the eigenvalues sit on the diagonal:

$$A = \\begin{pmatrix} \\lambda_1 & 0 \\\\ 0 & \\lambda_2 \\end{pmatrix}, \\qquad \\det A = \\lambda_1 \\lambda_2.$$

The characteristic polynomial is $p(\\lambda) = \\det(\\lambda I - A)$. Its roots are the eigenvalues, counted with multiplicity. A matrix is diagonalisable when it has $n$ linearly independent eigenvectors, which always happens for symmetric real matrices by the spectral theorem.

Quick check: for $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$ the trace is $4$ and the determinant is $3$, so the eigenvalues are $1$ and $3$.`,
  },
  'Theorem proof': {
    title: 'A short theorem',
    tex: true,
    text: `\\documentclass{amsart}
\\usepackage{amsmath,amssymb,amsthm}
\\newtheorem{theorem}{Theorem}[section]
\\newtheorem{lemma}[theorem]{Lemma}
\\theoremstyle{definition}
\\newtheorem{definition}[theorem]{Definition}

\\title{A short theorem with a proof}
\\author{Your Name}
\\date{\\today}

\\begin{document}
\\begin{abstract}
An example paper that shows equations, a theorem, a proof and a reference.
\\end{abstract}
\\maketitle

\\section{Introduction}

This draft shows how Slop Sans renders a real LaTeX document in the page preview. Write on the left, read on the right.

\\begin{definition}
A sequence $(a_n)$ converges to $L$ if for every $\\varepsilon > 0$ there is an $N$ such that $|a_n - L| < \\varepsilon$ for all $n \\geq N$.
\\end{definition}

\\begin{theorem}\\label{thm:main}
Every bounded monotone sequence of real numbers converges.
\\end{theorem}

\\begin{proof}
Let $(a_n)$ be nondecreasing and bounded above by $M$. The set $S = \\{a_n : n \\in \\mathbb{N}\\}$ is nonempty and bounded, so it has a supremum $L = \\sup S$. For any $\\varepsilon > 0$ there is an $N$ with $a_N > L - \\varepsilon$. Since the sequence is nondecreasing, for all $n \\geq N$ we have
\\[
  L - \\varepsilon < a_N \\leq a_n \\leq L,
\\]
so $|a_n - L| < \\varepsilon$. Hence $a_n \\to L$.
\\end{proof}

By Theorem~\\ref{thm:main} the sequence $a_n = 1 - 1/n$ converges to $1$.

\\end{document}
`,
  },
};
