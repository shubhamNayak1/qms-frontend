import { WORKFLOW_STAGES } from '../qms/qmsConstants';

// The path of a record, from the same list the record itself shows.
const path = (key) => `Steps: ${WORKFLOW_STAGES[key].map((s) => `${s.label} (${s.actor}${s.optional ? ', only when needed' : ''})`).join(', ')}.`;

/** The user guide. `product`: shown only where that product is installed. */
export const TOPICS = [
  {
    title: 'Getting started',
    topics: [
      { title: 'Sign in and password', steps: [
        'Enter your username and password. After too many wrong attempts the account is locked for a while; an administrator can unlock it earlier.',
        'Change your password at any time: open the menu at your name, top right, and choose Change password.',
        'If you forgot it, use “Forgot password” on the sign-in page.',
        'You are signed out after a time without activity. Save long texts now and then.',
      ] },
      { title: 'Electronic signature', steps: [
        'When you save, approve, reject or disable something, the system asks for your password. This is your electronic signature.',
        'Your name, the date and time and what you signed are kept with the record and cannot be changed.',
        'Never share your password: every signature made with it counts as yours.',
      ] },
      { title: 'Search', steps: [
        'Choose Search at the top of the page, or press Ctrl+K (Cmd+K on a Mac).',
        'Type part of a number, a title or a name. You only find what you may open.',
        'Choose a result to open it.',
      ] },
      { title: 'Notifications', steps: [
        'The bell at the top shows how much waits for you.',
        'To do lists the work that needs you now. It leaves the list when the work is done.',
        'History keeps earlier messages. Choosing one marks it as read.',
        'Choose what you get by email in your notification settings.',
      ] },
      { title: 'Dashboard', steps: [
        'The dashboard starts with your own work, followed by the figures of your department or site.',
        'Choose a figure to open the list behind it.',
        'People who see several departments can choose one at the top of the quality figures.',
      ] },
      { title: 'Out of office', products: ['DMS', 'QMS'], steps: [
        'Open the menu at your name and choose Out of office.',
        'Choose a person and the first and last day. During that time they can act for you on documents and, if you head a department, on its quality records.',
        'You can end it earlier. Every action shows the name of the person who did it.',
      ] },
      { title: 'Nothing is deleted', steps: [
        'Records, users and settings are never deleted. They are disabled, ended, archived or withdrawn with a reason.',
        'Most lists have a switch that also shows disabled entries, and you can enable them again there.',
      ] },
    ],
  },
  {
    title: 'Quality records', product: 'QMS',
    topics: [
      { title: 'Raise a record', steps: [
        'Open Quality and choose the kind of record: CAPA, deviation, incident, change control or market complaint.',
        'Choose New, fill in the fields and save. The record is a draft and gets its number.',
        'Open the draft, add files if you have them, and submit it. From now on it follows its steps.',
      ] },
      { title: 'Work on a record', steps: [
        'Open the record from the bell, the dashboard or the list. The steps at the top show where it is and who acts next.',
        'Fill in the part of your step. Fields marked with * are needed before the record can move on.',
        'Use the button of the step to pass it on. You sign once for the whole click.',
        'To send it back, choose the step it should return to and give a reason.',
      ] },
      { title: 'CAPA', steps: [
        path('capa'),
        'A target date more than the allowed number of days away needs a justification.',
        'After closing, the planned effectiveness checks are recorded one by one on the record.',
      ] },
      { title: 'Deviation', steps: [path('deviation'), 'If a CAPA is needed, press Raise CAPA at the top of the record. It is linked to the deviation and handed to the person who raised it. Incidents, complaints and change controls have the same button.'] },
      { title: 'Incident', steps: [path('incident'), 'If QA finds that the incident is a deviation, a deviation is raised from it and the two are linked.'] },
      { title: 'Change control', steps: [
        path('changeControl'),
        'QA chooses which departments comment: a team or single departments.',
      ] },
      { title: 'Market complaint', steps: [path('marketComplaint'), 'Enter the customer, product and batch as exactly as you know them; reports use them.'] },
      { title: 'Department comments and files', steps: [
        'QA can invite departments to comment or to add files, each with a date.',
        'The head of the department finds the request in the bell and answers on the record.',
        'The record moves on when the answers it needs are there.',
      ] },
      { title: 'More time for a record', steps: [
        'Open the record and ask for an extension of the target date, with a reason.',
        'The person who may approve it decides. The old date stays in the history.',
      ] },
      { title: 'Export and print', steps: [
        'Export above a list takes the records you see there, with your filters.',
        'Print on a record makes a PDF with all steps and signatures.',
      ] },
    ],
  },
  {
    title: 'Documents', product: 'DMS',
    topics: [
      { title: 'Find and read a document', steps: [
        'Open Documents. The library holds the version in force of every approved document.',
        'Search by number or title, or filter by type and department.',
        'Open the document to read it. If you must confirm reading, a button asks you to.',
      ] },
      { title: 'Make a document', steps: [
        'Choose to upload a file or to write the document here.',
        'Fill in type, title, department and the people who review and approve. The number comes from the document type.',
        'Submit the draft. Reviewers and approvers act in order and sign.',
        'After approval, people on the reading list can read it, and people trained on the earlier version get the training again. Set the effective date so that they have time; the page shows how many are ready.',
        'On its effective date the new version replaces the earlier one, which stays readable for those who may see it.',
      ] },
      { title: 'Change or retire a document', steps: [
        'Raise a change request on the document and say what should change and why.',
        'After it is accepted, a new version is made and goes through review and approval again.',
      ] },
      { title: 'Printed copies', steps: [
        'Numbered copies are issued to a person or a place and listed under Copies.',
        'When a new version comes, the old copies must be returned or destroyed. The list shows which are still out.',
      ] },
      { title: 'Periodic review', steps: [
        'The owner is told before the review date.',
        'Confirm that the document is still right, or raise a change.',
      ] },
    ],
  },
  {
    title: 'Training', product: 'LMS',
    topics: [
      { title: 'Do your training', steps: [
        'Open Training, My training. Each card says what to do next and until when.',
        'Self-study: start it, open every item and confirm that you read it.',
        'Class: it starts when your attendance is marked. You can read ahead.',
        'If there is an exam, take it after reading. Written answers are marked by a person, so that result comes later.',
        'Your certificates are below; Download PDF saves one.',
      ] },
      { title: 'Set up a training program', steps: [
        'Under Programs, create the program and add material, documents and exam questions while it is a draft.',
        'Raise it for review. A second person approves it: never the one who wrote it or handed it in.',
        'After approval, add a session (not for self-study), plan it, assign people and activate it.',
        'To change an approved program choose Revise. It becomes a draft and is reviewed again before anybody can go on.',
      ] },
      { title: 'Mark attendance', steps: [
        'Open the program and choose Attendance on the session.',
        'Mark each person as present or absent and save. This is possible from 2 days before to 2 days after the session.',
        'Being present starts the training for that person.',
      ] },
      { title: 'Mark written exam answers', steps: [
        'Open Exams to mark. Each exam shows all questions with the answers.',
        'Give points for the written answers. The result follows from the pass score of the program.',
        'You cannot mark your own exam.',
      ] },
    ],
  },
  {
    title: 'Reports and audit',
    topics: [
      { title: 'Reports', steps: [
        'Open Reports. The library has ready-made reports; choose one to download it.',
        'A log has one line for each record raised in the period you choose at the top.',
        'Build your own report by choosing columns and filters, save it, and run it again later.',
      ] },
      { title: 'Audit trail', steps: [
        'Open Audit and choose the activity trail. It shows who did what and when, with the old and the new value.',
        'Filter by date, person, area or action. Export takes what you filtered.',
        'A reviewer signs the trail for a period; signed reviews are listed there.',
      ] },
      { title: 'Audits and findings', steps: [
        'Under the audit programme, schedule an audit and start it on the day.',
        'Open Findings on the audit and record each finding with how serious it is, an owner and a due date. The owner is told.',
        'Close a finding by saying what was done. Where quality records are installed, Raise CAPA makes a CAPA from it.',
        'Mark the audit complete when all is recorded.',
      ] },
    ],
  },
  {
    title: 'Administration',
    topics: [
      { title: 'Add people', steps: [
        'Open Admin, People & access, Users. Add one person, or upload a list with the sample file.',
        'Give each person a department and a role. The role decides what they may do.',
        'When somebody leaves, disable the account. Their records and signatures stay.',
      ] },
      { title: 'Roles and permissions', steps: [
        'Permissions are given to roles under Admin, People & access, Permissions.',
        'A single person can get an extra permission, or lose one, on their own user page.',
        'Check regularly under Access review who may do what. Revoke takes the role away at once.',
      ] },
      { title: 'Security and policies', steps: [
        'Password rules and the lock after wrong attempts are under Security & compliance, Policies.',
        'Automatic sign-out and other security settings are under Security.',
      ] },
      { title: 'Look of printed pages', steps: [
        'Logo, header, footer and watermark of PDFs are under Configuration, PDF templates.',
        'Look at the sample before you save.',
      ] },
    ],
  },
];
