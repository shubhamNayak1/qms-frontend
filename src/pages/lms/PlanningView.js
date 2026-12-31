import React, { useState } from 'react';
import { Box } from '@mui/material';
import { Segmented } from '../../components/ui';
import JobRolesPanel from './JobRolesPanel';
import YearlyNeedsPanel from './YearlyNeedsPanel';
import TrainersPanel from './TrainersPanel';
import ClassroomsPanel from './ClassroomsPanel';

const PARTS = [
  { value: 'roles', label: 'Job roles', show: JobRolesPanel },
  { value: 'needs', label: 'Yearly needs', show: YearlyNeedsPanel },
  { value: 'trainers', label: 'Trainers', show: TrainersPanel },
  { value: 'rooms', label: 'Classrooms', show: ClassroomsPanel },
];

/** Training planning. A department head sees the yearly needs only. */
const PlanningView = ({ canPlan }) => {
  const parts = canPlan ? PARTS : PARTS.filter((p) => p.value === 'needs');
  const [part, setPart] = useState(parts[0].value);
  const Part = parts.find((p) => p.value === part).show;
  return (
    <>
      {parts.length > 1 && <Box sx={{ mb: 2 }}><Segmented size="sm" ariaLabel="Planning" value={part} onChange={setPart} options={parts} /></Box>}
      <Part canPlan={canPlan} />
    </>
  );
};

export default PlanningView;
