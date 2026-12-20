import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Project } from "../../../backend/src/models/project.models.js";

test("project model validates valid project data without a database", () => {
  const project = new Project({
    name: "Test Project",
    description: "Test description",
    createdBy: new mongoose.Types.ObjectId(),
  });

  assert.equal(project.validateSync(), undefined);
  assert.equal(project.name, "Test Project");
  assert.equal(project.description, "Test description");
});

test("project model requires a name and creator", () => {
  const missingName = new Project({ createdBy: new mongoose.Types.ObjectId() });
  const missingCreator = new Project({ name: "Test Project" });

  assert.ok(missingName.validateSync().errors.name);
  assert.ok(missingCreator.validateSync().errors.createdBy);
});

test("project names are trimmed", () => {
  const project = new Project({
    name: "  Trimmed Project  ",
    createdBy: new mongoose.Types.ObjectId(),
  });

  assert.equal(project.name, "Trimmed Project");
});

test("project description is optional", () => {
  const project = new Project({
    name: "No Description Project",
    createdBy: new mongoose.Types.ObjectId(),
  });

  assert.equal(project.validateSync(), undefined);
  assert.equal(project.description, undefined);
});

test("project creator references the User model and timestamps are enabled", () => {
  assert.equal(Project.schema.path("createdBy").options.ref, "User");
  assert.equal(Project.schema.options.timestamps, true);
});

test("project name has a unique index", () => {
  const nameIndex = Project.schema.indexes().find(([fields]) => fields.name === 1);

  assert.ok(nameIndex);
  assert.equal(nameIndex[1].unique, true);
});
