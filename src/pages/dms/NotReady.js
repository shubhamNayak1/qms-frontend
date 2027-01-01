import React, { useEffect, useState } from 'react';
import { Alert } from '@mui/material';
import { getCoursesOfDocumentApi } from '../../api/lmsApi';
import { useAuth } from '../../store/AuthContext';

/** Before a version is made effective: who has not read it, or not finished the training on it. */
const NotReady = ({ doc, scheduling }) => {
  const training = useAuth().hasProduct('LMS');
  const [courses, setCourses] = useState([]);
  useEffect(() => {
    if (training) getCoursesOfDocumentApi(doc.id).then((r) => setCourses(r.data?.data || [])).catch(() => setCourses([]));
  }, [doc.id, training]);
  const open = [
    ...(doc.readersAsked > doc.readersDone ? [`${doc.readersAsked - doc.readersDone} of ${doc.readersAsked} people have not read this version.`] : []),
    ...courses.filter((c) => c.asked > c.done).map((c) => `${c.asked - c.done} of ${c.asked} people have not finished the training “${c.title}”.`),
  ];
  if (!open.length) return null;
  return (
    <Alert severity="warning" sx={{ mb: 2 }}>
      {open.map((t) => <div key={t}>{t}</div>)}
      {scheduling ? 'They must finish by the day before.' : 'Choose a later date to give them time.'}
    </Alert>
  );
};

export default NotReady;
