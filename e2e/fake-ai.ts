import { createServer } from 'node:http';
/** Speaks just enough of the OpenAI format to stand in for a model. The answer depends on the task named in the prompt. */
createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const skill = (title: string, level = 0) => ({ title, summary: '', level, tier: 'core', hours: [1, 2] });
    let answer: unknown = {};
    if (raw.includes('You translate the short texts')) {
      const asked = (JSON.parse(raw) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'user')!.content;
      answer = { texts: (JSON.parse(/Texts: <data>(.*)<\/data>/.exec(asked)![1]!) as { n: number; text: string }[]).map((x) => ({ n: x.n, text: `${x.text}-tr` })) };
    } else if (raw.includes('interview questions.')) answer = { questions: [1, 2, 3].map((skill) => ({ skill, question: `What would you do in case ${skill}?` })) };
    else if (raw.includes('Judge every answer')) answer = { summary: 'A fair start.', results: [{ n: 1, verdict: 'strong', feedback: 'Convincing.' }, { n: 2, verdict: 'ok', feedback: 'Something is missing.' }, { n: 3, verdict: 'weak', feedback: 'Nothing was said.' }] };
    else if (raw.includes('PHOTOSYNTHESIS-MARKER')) answer = { title: 'Biology course', domain: 'science', levels: ['Basics', 'Exam'], nodes: [{ ...skill('Cells'), children: [skill('Membrane')] }, { ...skill('Photosynthesis', 1), children: [] }] };
    else if (/Chess/.test(raw) && /Openings/.test(raw)) answer = { nodes: [skill('Italian Game'), skill('Sicilian Defence')] };
    else if (/Chess/.test(raw)) answer = { title: 'Chess', domain: 'other', levels: ['Basics', 'Advanced'], nodes: [{ ...skill('Openings'), children: [] }, { ...skill('Tactics'), children: [skill('Forks'), skill('Pins')] }, { ...skill('Endgames', 1), children: [] }] };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
  });
}).listen(4873, '127.0.0.1');
