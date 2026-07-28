export const teacher = {
  name: "Ma'am Cruz",
  role: 'Grade 3 teacher',
  school: 'San Isidro Elementary School',
  grade: 'Grade 3',
}

export const libraryMaterials = [
  { id: 'fractions', title: 'Fractions: Parts of a Whole', subject: 'Math', grade: 'Grade 3', code: 'M3NS-Ia-1', competency: 'Visualize and represent fractions as parts of a whole using concrete objects and pictures.', trust: 'Verified', content: 'Start with familiar objects such as a pandesal, a mango, or a sheet of paper. Show learners that equal parts make a fraction fair: two equal parts make halves, four equal parts make fourths. Ask them to draw and shade one part of each whole.' },
  { id: 'place-value', title: 'Place Value to 10,000', subject: 'Math', grade: 'Grade 3', code: 'M3NS-Ib-4', competency: 'Read and write numbers up to 10,000 in symbols and in words.', trust: 'Verified', content: 'Use a place-value chart with thousands, hundreds, tens, and ones. Build numbers with bundled sticks or counters before moving to written notation.' },
  { id: 'measurement', title: 'Measuring With Standard Units', subject: 'Math', grade: 'Grade 3', code: 'M3ME-Ic-2', competency: 'Measure and compare lengths using appropriate standard units.', trust: 'Draft', content: 'Let learners estimate first, then measure classroom objects using rulers or tape measures. Record the result and unit together.' },
  { id: 'main-idea', title: 'Finding the Main Idea', subject: 'English', grade: 'Grade 3', code: 'EN3RC-Ia-2', competency: 'Identify the main idea and supporting details in short informational texts.', trust: 'Verified', content: 'Read a short paragraph aloud. Ask: “What is this mostly about?” Then let pupils underline details that tell more about that big idea.' },
  { id: 'context-clues', title: 'Meaning Through Context Clues', subject: 'English', grade: 'Grade 3', code: 'EN3V-Ib-7', competency: 'Infer the meaning of unfamiliar words using context clues.', trust: 'Verified', content: 'Choose a sentence with one new word. Read the words before and after it, then list clues that help a reader make a good guess.' },
  { id: 'oral-language', title: 'Speaking in Complete Sentences', subject: 'English', grade: 'Grade 3', code: 'EN3OL-Ic-5', competency: 'Use appropriate expressions in sharing ideas and experiences.', trust: 'Draft', content: 'Use picture prompts and sentence starters. Pair pupils for a short share, then invite two volunteers to model a complete response.' },
  { id: 'pangngalan', title: 'Pangngalan sa Paligid Natin', subject: 'Filipino', grade: 'Grade 3', code: 'F3WG-Ia-c-1', competency: 'Natutukoy ang pangngalan ng tao, bagay, hayop, lugar, at pangyayari.', trust: 'Verified', content: 'Magpakita ng mga larawan mula sa paaralan at komunidad. Pangkatin ang mga salita ayon sa tao, bagay, hayop, lugar, at pangyayari.' },
  { id: 'pang-uri', title: 'Paglalarawan Gamit ang Pang-uri', subject: 'Filipino', grade: 'Grade 3', code: 'F3WG-Ib-d-2', competency: 'Nagagamit ang pang-uri sa paglalarawan ng tao, bagay, hayop, at lugar.', trust: 'Verified', content: 'Pumili ng isang bagay sa silid-aralan. Hayaang magbigay ang mga bata ng mga salitang naglalarawan dito bago bumuo ng pangungusap.' },
  { id: 'pagbasa', title: 'Pag-unawa sa Maikling Kuwento', subject: 'Filipino', grade: 'Grade 3', code: 'F3PB-Ic-3', competency: 'Nasasagot ang mga tanong tungkol sa napakinggan o nabasang kuwento.', trust: 'Draft', content: 'Basahin ang kuwento nang may paghinto sa mahahalagang pangyayari. Gumamit ng sino, saan, kailan, ano, at bakit na tanong.' },
]

export const weekFocus = [
  { day: 'Tue', subject: 'Math', code: 'M3NS-Ia-1', title: 'Fractions: parts of a whole', type: 'Discussion', tone: 'teal' },
  { day: 'Wed', subject: 'English', code: 'EN3RC-Ia-2', title: 'Finding the main idea', type: 'Activity', tone: 'coral' },
  { day: 'Fri', subject: 'Math', code: 'M3NS-Ia-1', title: 'Fractions check-in', type: 'Quiz', tone: 'sun' },
]

export const scheduleDays = [
  { date: '7', day: 'Mon', entries: [{ code: 'M3NS-Ia-1', title: 'Fractions', type: 'Discussion', subject: 'Math' }] },
  { date: '8', day: 'Tue', entries: [{ code: 'EN3RC-Ia-2', title: 'Main idea', type: 'Activity', subject: 'English' }] },
  { date: '9', day: 'Wed', entries: [{ code: 'F3WG-Ia-c-1', title: 'Pangngalan', type: 'Discussion', subject: 'Filipino' }] },
  { date: '10', day: 'Thu', entries: [{ code: 'M3ME-Ic-2', title: 'Measuring', type: 'Activity', subject: 'Math' }] },
  { date: '11', day: 'Fri', entries: [{ code: 'M3NS-Ia-1', title: 'Fractions check-in', type: 'Quiz', subject: 'Math', adjusted: true }] },
  { date: '14', day: 'Mon', entries: [{ code: 'EN3V-Ib-7', title: 'Context clues', type: 'Discussion', subject: 'English' }] },
  { date: '15', day: 'Tue', entries: [{ code: 'F3WG-Ib-d-2', title: 'Pang-uri', type: 'Activity', subject: 'Filipino' }] },
  { date: '16', day: 'Wed', entries: [{ code: 'M3NS-Ib-4', title: 'Place value', type: 'Discussion', subject: 'Math' }] },
  { date: '17', day: 'Thu', entries: [{ code: 'EN3OL-Ic-5', title: 'Class sharing', type: 'Activity', subject: 'English' }] },
  { date: '18', day: 'Fri', entries: [{ code: 'F3PB-Ic-3', title: 'Kuwento check', type: 'Quiz', subject: 'Filipino' }] },
]

export const initialChat = [
  { id: 'teacher-question', role: 'teacher', text: 'Can you help me explain fractions to my Grade 3 class?' },
  { id: 'assistant-answer', role: 'assistant', text: 'Start with something your learners can picture: a pandesal shared by two friends. When the pandesal is split into two equal parts, each friend gets one-half. Emphasize “equal parts” before introducing the fraction symbols. Then let pairs fold paper circles and shade one-half and one-fourth.', sources: ['Fractions: Parts of a Whole', 'M3NS-Ia-1'] },
]

export const flashcards = [
  { id: 'fraction-intro', type: 'static', eyebrow: 'Big idea', title: 'Equal means fair', description: 'A fraction names equal parts of one whole. If the parts are not the same size, they are not equal fractions.' },
  { id: 'half', type: 'flip', front: 'What fraction is one of two equal parts?', back: 'One-half, written as 1/2.' },
  { id: 'whole', type: 'static', eyebrow: 'Remember', title: 'The whole comes first', description: 'Before naming a fraction, ask: “What is the whole object or group?”' },
  { id: 'fourth', type: 'flip', front: 'A circle has 4 equal parts. One part is called...', back: 'One-fourth, written as 1/4.' },
  { id: 'shade', type: 'flip', front: 'Shade 2 out of 4 equal parts. What fraction is shaded?', back: 'Two-fourths, written as 2/4.' },
  { id: 'compare', type: 'static', eyebrow: 'Talk prompt', title: 'Notice and explain', description: 'Which is bigger: one-half or one-fourth? Use a drawing to explain your thinking.' },
]