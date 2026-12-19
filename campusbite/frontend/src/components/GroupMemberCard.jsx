export default function GroupMemberCard({
  preference,
  createdById,
  currentStudentId
}) {
  const student = preference?.student || {};
  const studentId = String(student._id || preference?.student || "");
  const name = student.name || "Campus Student";
  const isCreator = createdById && String(createdById) === studentId;
  const isCurrentUser = currentStudentId && String(currentStudentId) === studentId;
  const cuisines = preference?.preferredCuisines || [];
  const budget = Number(preference?.budget || 0);

  return (
    <article className="gb-member-card">
      <div className="gb-member-top">
        <div className="gb-member-identity">
          <span className="gb-avatar" aria-hidden="true">
            {name.charAt(0).toUpperCase()}
          </span>
          <div>
            <div className="gb-member-name-row">
              <strong>{name}</strong>
              {isCurrentUser && <span className="gb-badge gb-badge-you">You</span>}
              {isCreator && <span className="gb-badge gb-badge-creator">Creator</span>}
            </div>
            <p className="gb-muted gb-small">
              {student.campus || "Campus Member"}
            </p>
          </div>
        </div>

        <div className="gb-member-budget">
          <span className="gb-muted gb-tiny">Budget</span>
          <strong>₹{budget}</strong>
        </div>
      </div>

      <div className="gb-member-tags">
        <span className="gb-pill gb-pill-diet">
          {preference?.dietaryPreference || "no-preference"}
        </span>
        {cuisines.length > 0 ? (
          cuisines.map((cuisine) => (
            <span key={cuisine} className="gb-pill">
              {cuisine}
            </span>
          ))
        ) : (
          <span className="gb-muted gb-small">No cuisine preference set</span>
        )}
      </div>

      {preference?.note && (
        <p className="gb-member-note">“{preference.note}”</p>
      )}
    </article>
  );
}
