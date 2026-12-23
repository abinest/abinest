export interface GroupNamePerson {
    id: string;
    email: string;
    name: string | null;
}
export declare function derivedGroupName(participants: readonly GroupNamePerson[], callerId: string): string;
