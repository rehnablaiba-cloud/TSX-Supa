// src/components/TestExecution/types.ts

export interface Props {
  module_name:           string;
  initialmodule_test_id: string;
  isAdmin?:              boolean;
  isViewOnly?:           boolean;
  onBack:                () => void;
}

export type Filter = "all" | "pass" | "fail" | "pending";

export interface ExecutionStep {
  stepId:              string;
  stepResultId:        string;
  module_test_id:      string;
  serial_no:           number;
  originalSerialNo:    number;
  action:              string;
  expected_result:     string;
  action_image_urls:   string[];
  expected_image_urls: string[];
  is_divider:   boolean;
  status:       "pass" | "fail" | "pending";
  remarks:      string;
  display_name: string;
}

export interface ModuleTestItem {
  id:         string;
  tests_name: string;
  test: { serial_no: string; name: string } | null;
}

export interface ImagePreviewState {
  urls:  string[];
  idx:   number;
  label: string;
}

/** Shape of a queued write — mirrors UpdateStepResultVars from hooks */
export interface PendingWrite {
  test_steps_id: string;
  module_name:   string;
  status:        "pass" | "fail" | "pending";
  remarks:       string;
  display_name:  string;
}

/** Shared handler contract for TableStepRow and MobileStepCard */
export interface StepHandlerProps {
  onUpdate:        (stepId: string, status: "pass" | "fail" | "pending", remarks: string) => void;
  onFocus:         (stepId: string) => void;
  onRemarksChange: (stepId: string, val: string) => void;
  onImageClick:    (urls: string[], idx: number, label: string) => void;
}
